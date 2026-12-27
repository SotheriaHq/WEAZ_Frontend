import { getCitiesForState } from '@/data/locations';
import { PHONE_COUNTRIES } from '@/utils/phoneCountries';
import { NIGERIA_LGAS } from '@/data/nigeriaLgas';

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


export type BrandLocationFields = {
  brandCountry?: string | null;
  brandState?: string | null;
  brandCity?: string | null;
};

type CanonicalBrandLocation = {
  country?: string | null;
  state?: string | null;
  city?: string | null;
  location?: string | null;
};

type CachedBrandLocation = BrandLocationFields & {
  companyLocation?: string | null;
  address?: string | null;
};

const cleanLocationPart = (value?: string | null): string | null =>
  value?.trim() || null;
const comparableLocationPart = (value?: string | null): string =>
  normalize(value ?? '');
const locationLabel = (...parts: Array<string | null>) =>
  parts.filter(Boolean).join(', ');

/** A returned canonical profile owns the entire tuple, including explicit nulls. */
export function resolveOwnerBrandLocation(
  profile: CanonicalBrandLocation | null | undefined,
  cached: CachedBrandLocation | null | undefined,
) {
  if (profile) {
    const country = cleanLocationPart(profile.country);
    const state = cleanLocationPart(profile.state);
    const city = cleanLocationPart(profile.city);
    return {
      country, state, city,
      location: cleanLocationPart(profile.location) ?? locationLabel(city, state, country),
    };
  }
  const country = cleanLocationPart(cached?.brandCountry);
  const state = cleanLocationPart(cached?.brandState);
  const city = cleanLocationPart(cached?.brandCity);
  return {
    country, state, city,
    location: cleanLocationPart(cached?.companyLocation) || locationLabel(city, state, country) || cleanLocationPart(cached?.address) || '',
  };
}

/** Quick Edit must not resubmit an untouched historical location. A deliberate
 * parent change transmits the current descendants, including explicit nulls.
 */
export function buildBrandLocationPatch(
  previous: BrandLocationFields,
  next: BrandLocationFields,
): BrandLocationFields {
  const changed = (field: keyof BrandLocationFields) =>
    comparableLocationPart(previous[field]) !== comparableLocationPart(next[field]);
  const countryChanged = changed('brandCountry');
  const stateChanged = changed('brandState');
  const cityChanged = changed('brandCity');
  return {
    ...(countryChanged ? { brandCountry: cleanLocationPart(next.brandCountry) } : {}),
    ...(countryChanged || stateChanged ? { brandState: cleanLocationPart(next.brandState) } : {}),
    ...(countryChanged || stateChanged || cityChanged ? { brandCity: cleanLocationPart(next.brandCity) } : {}),
  };
}

/** The same bundled relationship normalization used by the backend. */
const normalizeKnownPlace = (value?: string | null) =>
  (value ?? '').normalize('NFC').trim().toLowerCase().replace(/[‐‑‒–—-]/g, ' ').replace(/\s+/g, ' ');

const normalizeKnownState = (value?: string | null) => {
  const state = normalizeKnownPlace(value).replace(/\s+state$/, '');
  return ['abuja', 'abuja fct', 'fct', 'federal capital territory'].includes(state)
    ? 'federal capital territory' : state;
};

const areasByKnownState = new Map<string, Set<string>>();
for (const [state, areas] of Object.entries(NIGERIA_LGAS)) {
  const key = normalizeKnownState(state);
  const known = areasByKnownState.get(key) ?? new Set<string>();
  for (const area of areas) known.add(normalizeKnownPlace(area));
  areasByKnownState.set(key, known);
}
const knownNigerianAreas = new Set([...areasByKnownState.values()].flatMap(areas => [...areas]));

const nonCountries = new Set(['EU', 'AC', 'DG', 'EA', 'IC', 'TA']);
function knownCountryCode(country?: string | null) {
  const normalizedCountry = normalizeKnownPlace(country);
  return PHONE_COUNTRIES.find(({ iso2, name }) =>
    !nonCountries.has(iso2) &&
    (normalizeKnownPlace(iso2) === normalizedCountry || normalizeKnownPlace(name) === normalizedCountry),
  )?.iso2;
}

/** Brand-specific guard: reject only a relationship the local dataset disproves. */
export function isKnownNigerianAreaOutsideState(
  country?: string | null,
  state?: string | null,
  city?: string | null,
): boolean {
  if (knownCountryCode(country) !== 'NG') return false;
  const areas = areasByKnownState.get(normalizeKnownState(state));
  const area = normalizeKnownPlace(city);
  return !!areas && !!area && !areas.has(area) && knownNigerianAreas.has(area);
}

/** Reject a known Nigerian state and area pair under another known country. */
export function isKnownNigerianAreaOutsideCountry(
  country?: string | null,
  state?: string | null,
  city?: string | null,
): boolean {
  const code = knownCountryCode(country);
  if (!code || code === 'NG') return false;
  return areasByKnownState.get(normalizeKnownState(state))?.has(normalizeKnownPlace(city)) ?? false;
}
