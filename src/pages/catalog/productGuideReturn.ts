import type { ProductDto, ProductVariant } from '@/api/ProductApi';

type ReturnIdentity = { locationKey: string; productId: string; viewer: string | null; scope: number };
type Selection = { size: string; color: string; variantId?: string; mediaId?: string; detailsExpanded?: boolean; scrollY?: number; metadataScrollTop?: number };
export type ProductGuideReturn = ReturnIdentity & Selection & { nonce: number; savedAt: number };
let previous: ProductGuideReturn | null = null;
let nonce = 0;
const MAX_AGE = 30 * 60 * 1000;

export function rememberProductGuideReturn(identity: ReturnIdentity, selection: Selection) {
  previous = { ...identity, ...selection, nonce: ++nonce, savedAt: Date.now() };
}

// Only the exact original history entry and viewer security scope can restore.
export function peekProductGuideReturn(identity: ReturnIdentity): ProductGuideReturn | null {
  const saved = previous;
  if (!saved || Date.now() - saved.savedAt > MAX_AGE ||
      saved.locationKey !== identity.locationKey || saved.productId !== identity.productId ||
      saved.viewer !== identity.viewer || saved.scope !== identity.scope) return null;
  return saved;
}

export function consumeProductGuideReturn(saved: ProductGuideReturn) {
  if (previous?.nonce === saved.nonce) previous = null;
}

// Recommendation history can span several products. Keep only a bounded,
// in-memory set of exact history entries; no measurements, URLs or persistence.
const recommendationReturns = new Map<string, ProductGuideReturn>();
const MAX_RECOMMENDATION_ENTRIES = 12;
const recommendationKey = ({ locationKey, productId, viewer, scope }: ReturnIdentity) =>
  JSON.stringify([locationKey, productId, viewer, scope]);

function pruneRecommendationReturns(identity: ReturnIdentity) {
  for (const [key, saved] of recommendationReturns) {
    if (Date.now() - saved.savedAt > MAX_AGE || saved.viewer !== identity.viewer || saved.scope !== identity.scope) {
      recommendationReturns.delete(key);
    }
  }
}

export function rememberProductRecommendationReturn(identity: ReturnIdentity, selection: Selection) {
  pruneRecommendationReturns(identity);
  const key = recommendationKey(identity);
  recommendationReturns.delete(key);
  recommendationReturns.set(key, { ...identity, ...selection, nonce: ++nonce, savedAt: Date.now() });
  while (recommendationReturns.size > MAX_RECOMMENDATION_ENTRIES) {
    const oldest = recommendationReturns.keys().next();
    if (!oldest.done) recommendationReturns.delete(oldest.value);
  }
}

export function peekProductRecommendationReturn(identity: ReturnIdentity): ProductGuideReturn | null {
  pruneRecommendationReturns(identity);
  return recommendationReturns.get(recommendationKey(identity)) ?? null;
}

export function consumeProductRecommendationReturn(saved: ProductGuideReturn) {
  const key = recommendationKey(saved);
  if (recommendationReturns.get(key)?.nonce === saved.nonce) recommendationReturns.delete(key);
}

const exactVariant = (variant: ProductVariant, selection: Selection) =>
  (variant.size ?? '') === selection.size && (variant.color ?? '') === selection.color &&
  (!selection.variantId || variant.id === selection.variantId);

export function validateProductGuideReturn(product: ProductDto, selection: Selection) {
  const variants = product.variants ?? [];
  const matched = variants.find(variant => exactVariant(variant, selection));
  const unchosen = (!selection.size && variants.some(variant => variant.size)) ||
    (!selection.color && variants.some(variant => variant.color));
  if (!matched && unchosen) {
    // Leaving before every choice was made is not a lost selection. What was
    // chosen stays while some of it is still in stock, and the rest stays open.
    const fits = variants.filter(variant => (!selection.size || variant.size === selection.size) &&
      (!selection.color || variant.color === selection.color));
    const chosen = Boolean(selection.size || selection.color);
    return {
      size: fits.length ? selection.size : '',
      color: fits.length ? selection.color : '',
      needsReview: chosen && !fits.some(variant => Number(variant.stock) > 0),
    };
  }
  return {
    size: matched || !variants.length ? selection.size : '',
    color: matched || !variants.length ? selection.color : '',
    needsReview: (variants.length > 0 || Boolean(selection.size || selection.color || selection.variantId)) && (!matched || Number(matched.stock) <= 0),
  };
}

export function isGuideSelectionAvailable(variants: ProductVariant[], size: string, color: string) {
  return variants.some(variant => (variant.size ?? '') === size &&
    (variant.color ?? '') === color && Number(variant.stock) > 0);
}

export function stableProductMediaId(media?: { id?: string; fileUploadId?: string | null }): string | undefined {
  if (media?.fileUploadId) return media.fileUploadId;
  return media?.id && !/^img-\d+$/.test(media.id) ? media.id : undefined;
}

export function restoreProductGuidePosition(selection: Pick<Selection,'scrollY'|'metadataScrollTop'>) {
  if (selection.scrollY === undefined && selection.metadataScrollTop === undefined) return;
  const y = Number.isFinite(selection.scrollY) ? Math.max(0, selection.scrollY!) : 0;
  const panelY = Number.isFinite(selection.metadataScrollTop) ? Math.max(0, selection.metadataScrollTop!) : 0;
  let active = true;
  let frame = 0;
  let end = 0;
  const timers: number[] = [];
  const restore = () => {
    frame = 0;
    if (!active) return;
    const max = Math.max(0, (document.scrollingElement?.scrollHeight ?? document.documentElement.scrollHeight) - window.innerHeight);
    const destination = Math.min(y, max);
    if (Math.abs(window.scrollY - destination) > 1) window.scrollTo({ top: destination, behavior: 'instant' });
    const panel = document.getElementById('product-metadata-panel');
    if (panel) {
      const panelDestination = Math.min(panelY, Math.max(0, panel.scrollHeight - panel.clientHeight));
      if (Math.abs(panel.scrollTop - panelDestination) > 1) panel.scrollTop = panelDestination;
    }
  };
  const schedule = () => {
    if (active && !frame) frame = window.requestAnimationFrame(restore);
  };
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  resize?.observe(document.documentElement);
  if (document.body) resize?.observe(document.body);
  const panel = document.getElementById('product-metadata-panel');
  if (panel) resize?.observe(panel);

  const finish = () => {
    if (!active) return;
    active = false;
    if (frame) window.cancelAnimationFrame(frame);
    timers.forEach(timer => window.clearTimeout(timer));
    window.clearTimeout(end);
    resize?.disconnect();
    document.removeEventListener('load', schedule, true);
    document.removeEventListener('error', schedule, true);
    window.removeEventListener('wheel', finish);
    window.removeEventListener('pointerdown', finish);
    window.removeEventListener('touchstart', finish);
    window.removeEventListener('keydown', keyScroll);
  };
  const keyScroll = (event: KeyboardEvent) => {
    if (['Tab','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) finish();
  };
  document.addEventListener('load', schedule, true);
  document.addEventListener('error', schedule, true);
  window.addEventListener('wheel', finish, { passive: true });
  window.addEventListener('pointerdown', finish, { passive: true });
  window.addEventListener('touchstart', finish, { passive: true });
  window.addEventListener('keydown', keyScroll);
  schedule();
  for (const delay of [50,150,350,750,1250,2000,2800]) timers.push(window.setTimeout(schedule, delay));
  end = window.setTimeout(finish, 3000);
  return finish;
}
