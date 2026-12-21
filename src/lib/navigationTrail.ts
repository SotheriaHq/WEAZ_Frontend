export const NAVIGATION_TRAIL_STORAGE_KEY = 'aru.navigation.trail';
const MAX_TRAIL_LENGTH = 200;
const TRANSIENT_PATHS = /^\/(login|signup|sign-up|forgot-password|reset-password|verify-email|email\/verify|auth)(\/|$)/;

export type TrailAction = 'PUSH' | 'REPLACE' | 'POP';

const STUDIO_PARENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/studio\/store\/collections\/.+/, '/studio/store?view=collections'],
  [/^\/studio\/store\/.+/, '/studio/store'],
  [/^\/studio\/verification\/.+/, '/studio/verification'],
  [/^\/studio\/verification$/, '/studio/store'],
  [/^\/studio\/custom-orders\/.+/, '/studio?tab=orders&orderTab=custom'],
  [/^\/studio\/staff\/.+/, '/studio/staff'],
  [/^\/studio\/.+/, '/studio'],
  [/^\/settings\/.+/, '/settings'],
  [/^\/admin\/.+/, '/admin'],
];

const pathnameOf = (href: string) => href.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';

export function currentHistoryIndex(): number | null {
  if (typeof window === 'undefined') return null;
  const index = (window.history.state as { idx?: number } | null)?.idx;
  return typeof index === 'number' ? index : null;
}

export function readNavigationTrail(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(NAVIGATION_TRAIL_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.map((entry) => (typeof entry === 'string' ? entry : '')) : [];
  } catch {
    return [];
  }
}

export function recordNavigation(href: string, index: number | null, action: TrailAction): void {
  if (index === null || index < 0) return;
  const trail = readNavigationTrail();
  const next = action === 'PUSH' ? trail.slice(0, index) : trail.slice();
  next[index] = href;
  for (let position = 0; position < next.length; position += 1) {
    if (typeof next[position] !== 'string') next[position] = '';
  }
  const overflow = Math.max(0, next.length - MAX_TRAIL_LENGTH);
  for (let position = 0; position < overflow; position += 1) next[position] = '';
  try {
    window.sessionStorage.setItem(NAVIGATION_TRAIL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return;
  }
}

export function resolveBackDelta(
  trail: readonly string[],
  index: number | null,
  currentPathname: string,
): number | null {
  if (index === null) return null;
  const current = pathnameOf(currentPathname);
  for (let position = Math.min(index, trail.length) - 1; position >= 0; position -= 1) {
    const entry = trail[position];
    if (!entry) return null;
    const pathname = pathnameOf(entry);
    if (pathname !== current && !TRANSIENT_PATHS.test(pathname)) return position - index;
  }
  return null;
}

export function resolveParentPath(pathname: string): string {
  const current = pathnameOf(pathname);
  return STUDIO_PARENTS.find(([pattern]) => pattern.test(current))?.[1] ?? '/';
}
