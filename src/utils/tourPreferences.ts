
export type TourKey = 'wiez_tour_design_create' | 'wiez_tour_product_create' | 'wiez_tour_runway_web';

const userScopedKey = (tourKey: TourKey, userId?: string | null): string | null => {
  const normalized = String(userId ?? '').trim();
  return normalized ? `${tourKey}:${normalized}` : null;
};

const readFlag = (key: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(key));
  } catch {
    return false;
  }
};

const writeFlag = (key: string): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // Best-effort: a storage failure must never break the tour UI.
  }
};

export const hasSeenTour = (
  tourKey: TourKey,
  userId?: string | null,
): boolean => {
  const scoped = userScopedKey(tourKey, userId);
  if (tourKey === 'wiez_tour_runway_web' && scoped) return readFlag(scoped);
  if (scoped && readFlag(scoped)) return true;
  return readFlag(tourKey);
};

export const markTourSeen = (
  tourKey: TourKey,
  userId?: string | null,
): void => {
  const scoped = userScopedKey(tourKey, userId);
  if (scoped) {
    writeFlag(scoped);
    return;
  }
  writeFlag(tourKey);
};
