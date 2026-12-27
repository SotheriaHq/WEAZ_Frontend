import { getCitiesForState } from '@/data/locations';

const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');

const withoutStateSuffix = (state: string) =>
  state.trim().replace(/\s+state$/i, '');

/**
 * The cities or LGAs known offline for a state, or an empty list when the
 * state is not one we hold a list for. Accepts "Bayelsa" and "Bayelsa State".
 */
export function knownAreasForState(country?: string | null, state?: string | null): string[] {
  if (!country?.trim() || !state?.trim()) return [];
  const direct = getCitiesForState(country, state.trim());
  if (direct.length > 0) return direct;
  const bare = withoutStateSuffix(state);
  return bare && bare !== state.trim() ? getCitiesForState(country, bare) : [];
}

/**
 * True when we hold the state's list of areas and the city is not on it, as
 * with Ikeja (Lagos) saved under Bayelsa. Unknown states and empty fields
 * are never treated as a mismatch, so free text still works where we have
 * no list.
 */
export function isAreaOutsideState(
  country?: string | null,
  state?: string | null,
  city?: string | null,
): boolean {
  if (!city?.trim()) return false;
  const areas = knownAreasForState(country, state);
  if (areas.length === 0) return false;
  const target = normalize(city);
  return !areas.some((area) => normalize(area) === target);
}
