
export const PATCH_LABEL = 'Patch';
export const PATCHED_LABEL = 'Patched';
export const PATCH_UPDATING_LABEL = 'Updating…';

export function patchToastMessage(
  patched: boolean,
  brandName?: string | null,
): string {
  const brand = brandName?.trim();
  if (patched) {
    return brand
      ? `Patch successful — you're now patched on ${brand}.`
      : 'Patch successful.';
  }
  return brand ? `Unpatched from ${brand}.` : 'Unpatched.';
}

export function patchButtonLabel(patched: boolean, loading?: boolean): string {
  if (loading) return PATCH_UPDATING_LABEL;
  return patched ? `✓ ${PATCHED_LABEL}` : PATCH_LABEL;
}

export function patchButtonColorClasses(patched: boolean): string {
  return patched
    ? 'border border-violet-300/70 bg-gradient-to-r from-violet-200 to-pink-200 text-violet-900 hover:from-violet-200 hover:to-pink-300 dark:border-violet-500/40 dark:from-violet-700/50 dark:to-pink-700/40 dark:text-violet-50'
    : 'border border-violet-200 bg-gradient-to-r from-slate-100 to-violet-100 text-violet-800 hover:from-slate-100 hover:to-violet-200 dark:border-violet-700/40 dark:from-slate-800 dark:to-violet-900/50 dark:text-violet-100';
}

export function patchMenuRowColorClasses(patched: boolean): string {
  return patched
    ? 'text-violet-700 bg-violet-50 hover:bg-violet-100 dark:text-violet-300 dark:bg-violet-900/25 dark:hover:bg-violet-900/40'
    : 'text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10';
}
