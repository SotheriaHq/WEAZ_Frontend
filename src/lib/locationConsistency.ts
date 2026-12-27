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

/** Refuse a known Nigerian state/LGA pair when a recognized different country
 * was entered. Unsupported or incomplete geography remains free-text.
 */
export function isKnownNigerianAreaOutsideCountry(
  country?: string | null,
  state?: string | null,
  city?: string | null,
): boolean {
  if (!country?.trim() || !state?.trim() || !city?.trim()) return false;
  const normalizedCountry = normalize(country);
  const knownCountry = PHONE_COUNTRIES.find(({ iso2, name }) =>
    normalize(iso2) === normalizedCountry || normalize(name) === normalizedCountry,
  );
  if (!knownCountry || knownCountry.iso2 === 'NG') return false;
  const normalizeArea = (value: string) => normalize(value).replace(/\s*-\s*/g, '-');
  const stateKey = normalize(withoutStateSuffix(state));
  const canonicalState = ['abuja', 'abuja fct', 'fct', 'federal capital territory'].includes(stateKey)
    ? 'Federal Capital Territory'
    : Object.keys(NIGERIA_LGAS).find((key) => normalize(key) === stateKey);
  const areas = canonicalState ? NIGERIA_LGAS[canonicalState] : [];
  return areas.some((area) => normalizeArea(area) === normalizeArea(city));
}
