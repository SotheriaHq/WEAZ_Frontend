import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { currentHistoryIndex, readNavigationTrail, safeNavigationTrailHref } from '@/lib/navigationTrail';

const SETTINGS_ROOT = '/settings';
const INVALID_PATH = /^\/(?:auth|login|signup|sign-up|forgot-password|reset-password|verify-email)(?:\/|$)|^\/(?:email\/(?:verify|reset)|change-email\/confirm|admin\/reset-password)(?:\/|$)/i;

export function safeSettingsPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  for (const char of value) {
    if (char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127) return null;
  }
  try {
    const url = new URL(value, 'https://settings.invalid');
    if (url.origin !== 'https://settings.invalid' || INVALID_PATH.test(url.pathname) || /%2f|%5c/i.test(url.pathname)) return null;
    return safeNavigationTrailHref(`${url.pathname}${url.search}${url.hash}`) || null;
  } catch {
    return null;
  }
}

export function isSettingsRoute(value: string): boolean {
  const path = value.split(/[?#]/, 1)[0];
  return path === SETTINGS_ROOT || path.startsWith(SETTINGS_ROOT + '/');
}

type SettingsRouteState = { settingsOrigin?: unknown; settingsPrevious?: unknown; settingsMenu?: boolean };
type BackPlan = { delta: number } | { href: string } | { menu: true };

export function settingsBackPlan(trail: readonly string[], index: number | null, current: string, state: unknown): BackPlan {
  const options = state && typeof state === 'object' ? state as SettingsRouteState : {};
  const previous = safeSettingsPath(options.settingsPrevious);
  const origin = safeSettingsPath(options.settingsOrigin);
  if (index !== null) {
    for (let i = Math.min(index, trail.length) - 1; i >= 0; i--) {
      if (!trail[i]) break;
      const href = safeSettingsPath(trail[i]);
      if (!href || href === current) continue;
      return { delta: i - index };
    }
  }
  if (previous && previous !== current && isSettingsRoute(previous)) return { href: previous };
  if (origin && origin !== current && !isSettingsRoute(origin)) return { href: origin };
  return current === SETTINGS_ROOT ? { menu: true } : { href: SETTINGS_ROOT };
}

export function settingsEntryState(from: string): SettingsRouteState {
  const href = safeSettingsPath(from);
  return href && !isSettingsRoute(href) ? { settingsOrigin: href } : {};
}

export function useSettingsNavigation(showMenu: () => void) {
  const location = useLocation();
  const navigate = useNavigate();
  const current = `${location.pathname}${location.search}${location.hash}`;
  const state = location.state as SettingsRouteState | undefined;
  const navigateTo = useCallback((to: string) => {
    const href = safeSettingsPath(to);
    if (!href || href === current) return;
    navigate(href, { state: { settingsOrigin: safeSettingsPath(state?.settingsOrigin), settingsPrevious: safeSettingsPath(current) } });
  }, [current, navigate, state?.settingsOrigin]);

  const back = useCallback(() => {
    const plan = settingsBackPlan(readNavigationTrail(), currentHistoryIndex(), current, state);
    if ('delta' in plan) navigate(plan.delta);
    else if ('menu' in plan) showMenu();
    else navigate(plan.href, { replace: true, state: isSettingsRoute(plan.href) ? { settingsOrigin: safeSettingsPath(state?.settingsOrigin), settingsMenu: plan.href === SETTINGS_ROOT } : undefined });
  }, [current, navigate, showMenu, state]);
  return { back, navigateTo, openMenuOnEntry: Boolean(state?.settingsMenu) };
}
