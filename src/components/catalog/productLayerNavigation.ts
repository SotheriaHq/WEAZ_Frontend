import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { useLocation, useNavigate } from 'react-router-dom';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';

export const PRODUCT_LAYER_PARAM = 'productLayer';
export const BRAND_LAYER_PARAM = 'productLayerBrand';
const RELATED = ['productLayerCollection', 'productLayerCollectionTitle'] as const;
const STATE_KEY = 'aruProductLayer';
type LayerOrigin = { route: string; key: string; depth: number; listing: boolean; security: string };
export type ProductLayerSource = { collectionId?: string; collectionTitle?: string };
export type ProductLayerOpener = { route: string; element: HTMLElement; id: string; ordinal: number; x: number; y: number; ancestors: { element: HTMLElement; depth: number; x: number; y: number }[] };
const openerByOrigin = new Map<string, ProductLayerOpener>();
let openerSecurity: string | undefined;
export function resetProductLayerSnapshots(security: string) {
  if (openerSecurity === security) return;
  openerByOrigin.clear(); layerEntryOpeners.clear(); layerEntryScrolls.clear(); openerSecurity = security;
}
function useLayerSecurity() {
  const identity = useSyncExternalStore(subscribeAccessToken, getApiSecurityIdentity, () => null);
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, () => -1);
  return JSON.stringify([identity, scope]);
}
const layerEntryOpeners = new Map<string, { marker: string; ordinal: number }>();
const layerEntryScrolls = new Map<string, number>();
export function rememberLayerEntryScroll(key: string, position: number) {
  if (!Number.isFinite(position)) return;
  layerEntryScrolls.set(key, Math.max(0, position));
  if (layerEntryScrolls.size > 32) layerEntryScrolls.delete(layerEntryScrolls.keys().next().value!);
}
export function readLayerEntryScroll(key: string) { return layerEntryScrolls.get(key) ?? 0; }
// Navigation occurs synchronously; a preceding scroll event may still be
// queued, so snapshot the outgoing, loaded pane before replacing its child.
export function captureLayerEntryScroll(key: string) {
  const pane = document.querySelector<HTMLElement>('[data-product-layer-scroll]');
  if (pane && !pane.closest('[hidden]') && pane.querySelector('[data-product-layer-content-ready="true"]')) rememberLayerEntryScroll(key, pane.scrollTop);
}
function entryTargets(marker: string) { return Array.from(document.querySelectorAll<HTMLElement>('[data-product-layer] [data-product-layer-nav], [data-product-layer] [data-card-branch="product"][data-product-id]')).filter(el => (el.dataset.productLayerNav || el.dataset.productId) === marker); }
function rememberLayerEntry(key: string, marker: string) {
  const targets = entryTargets(marker);
  const active = document.activeElement;
  const ordinal = Math.max(0, targets.findIndex(el => el === active || el.contains(active)));
  layerEntryOpeners.set(key, { marker, ordinal });
  if (layerEntryOpeners.size > 32) layerEntryOpeners.delete(layerEntryOpeners.keys().next().value!);
}
export function restoreLayerEntryFocus(key: string) {
  const entry = layerEntryOpeners.get(key);
  if (!entry) return false;
  const node = entryTargets(entry.marker)[entry.ordinal];
  const target = node?.matches('[data-product-layer-nav]') ? node : node?.querySelector<HTMLElement>('[data-product-opener]') ?? node;
  if (!target) return false;
  target.focus({ preventScroll: true });
  return document.activeElement === target;
}
const allProductOpeners = (id: string) => Array.from(document.querySelectorAll<HTMLElement>('[data-product-layer-opener], [data-card-branch="product"][data-product-id]')).filter(el => (el.dataset.productLayerOpener || el.dataset.productId) === id);
const openerForCard = (card: HTMLElement) => card.matches('[data-product-layer-opener]') ? card : card.querySelector<HTMLElement>('[data-product-opener]') ?? card;
export function resolveProductLayerOpener(snapshot: ProductLayerOpener) {
  if (snapshot.element.isConnected) return snapshot.element;
  const card = allProductOpeners(snapshot.id)[snapshot.ordinal];
  return card ? openerForCard(card) : null;
}
function captureOpener(route: string, id: string, target: HTMLElement): ProductLayerOpener {
  const cards = allProductOpeners(id);
  const ordinal = Math.max(0, cards.findIndex(card => card === target || card.contains(target)));
  const ancestors: ProductLayerOpener['ancestors'] = [];
  let depth = 0;
  for (let el = target.parentElement; el; el = el.parentElement) {
    depth++;
    if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) ancestors.push({ element: el, depth, x: el.scrollLeft, y: el.scrollTop });
  }
  return { route, element: target, id, ordinal, x: window.scrollX, y: window.scrollY, ancestors };
}
export function restoreProductLayerOpener(snapshot: ProductLayerOpener) {
  const target = resolveProductLayerOpener(snapshot);
  if (!target) return false;
  for (const entry of snapshot.ancestors) {
    let current = target;
    for (let depth = 0; depth < entry.depth; depth++) current = current.parentElement ?? current;
    const ancestor = entry.element.isConnected ? entry.element : current;
    ancestor.scrollLeft = entry.x;
    ancestor.scrollTop = entry.y;
  }
  window.scrollTo({ left: snapshot.x, top: snapshot.y, behavior: 'instant' });
  target.focus({ preventScroll: true });
  return document.activeElement === target;
}
const allowedId = (id: string | null): id is string => Boolean(id && /^[A-Za-z0-9_-]{1,128}$/.test(id));

export function supportsProductLayer(pathname: string) {
  if (/^\/(?:store\/(?:essentials|create|my|dashboard|payouts)|brand\/reviews)\/?$/.test(pathname)) return false;
  return pathname === '/' || /^\/(?:market(?:\/sections\/[^/]+)?|search|profile(?:\/[^/]+)?|brand\/[^/]+|store\/[^/]+|collections\/[^/]+)\/?$/.test(pathname);
}
export function readProductLayer(pathname: string, search: string) {
  const params = new URLSearchParams(search);
  const id = params.get(PRODUCT_LAYER_PARAM);
  return supportsProductLayer(pathname) && allowedId(id) ? id : null;
}
export function readBrandLayer(pathname: string, search: string) {
  const params = new URLSearchParams(search);
  const id = params.get(BRAND_LAYER_PARAM);
  return supportsProductLayer(pathname) && !params.has(PRODUCT_LAYER_PARAM) && allowedId(id) ? id : null;
}
export function clearProductLayer(search: string) {
  const params = new URLSearchParams(search);
  params.delete(PRODUCT_LAYER_PARAM);
  params.delete(BRAND_LAYER_PARAM);
  RELATED.forEach(key => params.delete(key));
  const value = params.toString();
  return value ? '?' + value : '';
}
export function productLayerSearch(search: string, id: string, source?: ProductLayerSource) {
  const params = new URLSearchParams(clearProductLayer(search));
  params.set(PRODUCT_LAYER_PARAM, id);
  if (source?.collectionId) params.set(RELATED[0], source.collectionId);
  if (source?.collectionTitle) params.set(RELATED[1], source.collectionTitle);
  return '?' + params.toString();
}
export function readProductLayerSource(search: string): ProductLayerSource {
  const params = new URLSearchParams(search);
  return { collectionId: params.get(RELATED[0]) || undefined, collectionTitle: params.get(RELATED[1]) || undefined };
}
function originFor(location: { pathname: string; search: string; hash: string; state: unknown }): LayerOrigin | undefined {
  const origin = (location.state as Record<string, unknown> | null)?.[STATE_KEY] as LayerOrigin | undefined;
  const route = location.pathname + clearProductLayer(location.search) + location.hash;
  return origin?.route === route && typeof origin.key === 'string' && Number.isSafeInteger(origin.depth) && origin.depth >= 0 ? origin : undefined;
}
export function productLayerOpener(location: Parameters<typeof originFor>[0]) {
  const origin = originFor(location);
  return origin ? openerByOrigin.get(origin.key) : undefined;
}
export function useProductLayerNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const embedded = useEmbeddedSurface() === 'mobile-app';
  const security = useLayerSecurity();
  const seenSecurity = useRef(security);
  const enabled = !embedded && supportsProductLayer(location.pathname);
  const rawProductId = enabled ? readProductLayer(location.pathname, location.search) : null;
  const rawBrandId = enabled ? readBrandLayer(location.pathname, location.search) : null;
  const origin = originFor(location);
  const stale = Boolean((rawProductId || rawBrandId) && (seenSecurity.current !== security || (origin && origin.security !== security)));
  const productId = stale ? null : rawProductId;
  const brandId = stale ? null : rawBrandId;
  const active = Boolean(productId || brandId);
  useLayoutEffect(() => {
    resetProductLayerSnapshots(security);
    if (!stale) seenSecurity.current = security;
  }, [security, stale]);
  const open = useCallback((id: string, source?: ProductLayerSource, opener?: HTMLElement | null) => {
    if (!enabled || stale || !allowedId(id)) return false;
    const previous = active ? originFor(location) : undefined;
    const route = location.pathname + clearProductLayer(location.search) + location.hash;
    const key = previous?.key ?? location.key;
    if (!active) {
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const cards = allProductOpeners(id);
      const card = cards.find(el => active && el.contains(active)) ?? cards[0];
      const target = opener ?? (active && card?.contains(active) ? active : card ? openerForCard(card) : null) ?? active;
      if (target) {
        openerByOrigin.set(key, captureOpener(route, id, target));
        if (openerByOrigin.size > 32) openerByOrigin.delete(openerByOrigin.keys().next().value!);
      }
    }
    if (id === productId) return true;
    if (active) { captureLayerEntryScroll(location.key); rememberLayerEntry(location.key, id); }
    const state = { ...(location.state && typeof location.state === 'object' ? location.state : {}), [STATE_KEY]: { route, key, depth: (previous?.depth ?? 0) + 1, listing: previous?.listing ?? !active, security } };
    navigate({ pathname: location.pathname, search: productLayerSearch(location.search, id, source), hash: location.hash }, { state, preventScrollReset: true });
    return true;
  }, [enabled, location, navigate, productId, active, security, stale]);
  const openBrand = useCallback((id: string) => {
    if (!enabled || !active || !allowedId(id)) return false;
    if (brandId === id) return true;
    captureLayerEntryScroll(location.key); rememberLayerEntry(location.key, id);
    const previous = originFor(location);
    const route = location.pathname + clearProductLayer(location.search) + location.hash;
    const params = new URLSearchParams(clearProductLayer(location.search));
    params.set(BRAND_LAYER_PARAM, id);
    const state = { ...(location.state && typeof location.state === 'object' ? location.state : {}), [STATE_KEY]: { route, key: previous?.key ?? location.key, depth: (previous?.depth ?? 0) + 1, listing: previous?.listing ?? false, security } };
    navigate({ pathname: location.pathname, search: '?' + params.toString(), hash: location.hash }, { state, preventScrollReset: true });
    return true;
  }, [enabled, active, brandId, location, navigate, security]);
  const close = useCallback((all = true) => {
    if (!active) return;
    captureLayerEntryScroll(location.key);
    const origin = originFor(location);
    if (origin && origin.depth > 0 && (!all || origin.listing)) {
      navigate(all ? -origin.depth : -1);
      return;
    }
    const state = { ...(location.state && typeof location.state === 'object' ? location.state : {}) };
    delete (state as Record<string, unknown>)[STATE_KEY];
    navigate({ pathname: location.pathname, search: clearProductLayer(location.search), hash: location.hash }, { state, replace: true, preventScrollReset: true });
  }, [location, navigate, active]);
  return { enabled, productId, brandId, active, stale, security, open, openBrand, close };
}

/** Only the persistent shell owns URL cleanup. Every consumer deactivates stale content synchronously. */
export function useProductLayerSecurityFence() {
  const location = useLocation();
  const navigate = useNavigate();
  const { stale, security, active } = useProductLayerNavigation();
  useLayoutEffect(() => {
    if (!stale) {
      if (active && !originFor(location)) {
        const state = { ...(location.state && typeof location.state === 'object' ? location.state : {}), [STATE_KEY]: { route: location.pathname + clearProductLayer(location.search) + location.hash, key: location.key, depth: 0, listing: false, security } };
        navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { state, replace: true, preventScrollReset: true });
      }
      return;
    }
    resetProductLayerSnapshots(security);
    const state = { ...(location.state && typeof location.state === 'object' ? location.state : {}) };
    delete (state as Record<string, unknown>)[STATE_KEY];
    navigate({ pathname: location.pathname, search: clearProductLayer(location.search), hash: location.hash }, { state, replace: true, preventScrollReset: true });
  }, [stale, security, active, location, navigate]);
  return { active, security };
}
