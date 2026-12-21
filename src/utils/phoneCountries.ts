import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  getExampleNumber,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/max';
import examples from 'libphonenumber-js/examples.mobile.json';


export interface PhoneCountry {
  iso2: CountryCode;
  name: string;
  callingCode: string;
  flag: string;
}

const toFlagEmoji = (iso2: string): string =>
  iso2
    .toUpperCase()
    .replace(/./g, (char) =>
      String.fromCodePoint(127397 + (char.codePointAt(0) ?? 0)),
    );

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const countryName = (iso2: string): string => {
  try {
    return regionNames?.of(iso2) || iso2;
  } catch {
    return iso2;
  }
};

const PRIORITY_ISO2: CountryCode[] = ['NG', 'GH', 'KE', 'ZA', 'GB', 'US'];

export const PHONE_COUNTRIES: PhoneCountry[] = (() => {
  const all = getCountries().map((iso2) => ({
    iso2,
    name: countryName(iso2),
    callingCode: String(getCountryCallingCode(iso2)),
    flag: toFlagEmoji(iso2),
  }));

  const priority = PRIORITY_ISO2.map((iso2) =>
    all.find((entry) => entry.iso2 === iso2),
  ).filter((entry): entry is PhoneCountry => Boolean(entry));

  const rest = all
    .filter((entry) => !PRIORITY_ISO2.includes(entry.iso2))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...priority, ...rest];
})();

const PHONE_COUNTRY_BY_ISO2 = new Map<string, PhoneCountry>(
  PHONE_COUNTRIES.map((entry) => [entry.iso2, entry]),
);

export const getPhoneCountry = (iso2?: string): PhoneCountry | undefined =>
  iso2 ? PHONE_COUNTRY_BY_ISO2.get(iso2.toUpperCase()) : undefined;

export const getDialCode = (iso2?: string): string => {
  const country = getPhoneCountry(iso2);
  return country ? `+${country.callingCode}` : '';
};

export const getExampleNationalNumber = (iso2: CountryCode): string => {
  try {
    const example = getExampleNumber(iso2, examples);
    return example ? example.formatNational().replace(/^0/, '') : '';
  } catch {
    return '';
  }
};

export interface PhoneCompleteness {
  isValid: boolean;
  isEmpty: boolean;
  e164: string | null;
  error: string | null;
}

export const checkPhoneCompleteness = (
  nationalNumber: string,
  iso2: CountryCode,
): PhoneCompleteness => {
  const digits = String(nationalNumber ?? '').replace(/\D/g, '');
  if (!digits) {
    return { isValid: false, isEmpty: true, e164: null, error: null };
  }

  const trimmed = digits.replace(/^0+/, '');
  if (!trimmed) {
    return {
      isValid: false,
      isEmpty: false,
      e164: null,
      error: 'Enter your phone number',
    };
  }

  const country = getPhoneCountry(iso2);
  const parsed = parsePhoneNumberFromString(
    `+${country?.callingCode ?? ''}${trimmed}`,
  );

  if (parsed?.isValid()) {
    return {
      isValid: true,
      isEmpty: false,
      e164: parsed.format('E.164'),
      error: null,
    };
  }

  const example = getExampleNationalNumber(iso2);
  const expectedDigits = example.replace(/\D/g, '').length;
  const name = country?.name ?? iso2;

  if (expectedDigits && trimmed.length < expectedDigits) {
    return {
      isValid: false,
      isEmpty: false,
      e164: null,
      error: `Too short for ${name} — expected ${expectedDigits} digits after ${getDialCode(iso2)}, you entered ${trimmed.length}.`,
    };
  }
  if (expectedDigits && trimmed.length > expectedDigits) {
    return {
      isValid: false,
      isEmpty: false,
      e164: null,
      error: `Too long for ${name} — expected ${expectedDigits} digits after ${getDialCode(iso2)}, you entered ${trimmed.length}.`,
    };
  }

  return {
    isValid: false,
    isEmpty: false,
    e164: null,
    error: `That is not a valid ${name} phone number.`,
  };
};

export const formatAsYouType = (
  nationalNumber: string,
  iso2: CountryCode,
): string => {
  const digits = String(nationalNumber ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return new AsYouType(iso2).input(digits);
};

export const splitE164 = (
  value: unknown,
  fallbackIso2: CountryCode = 'NG',
): { iso2: CountryCode; nationalNumber: string } => {
  const text = String(value ?? '').trim();
  if (!text) return { iso2: fallbackIso2, nationalNumber: '' };

  const parsed = parsePhoneNumberFromString(text, fallbackIso2);
  if (parsed?.country) {
    return {
      iso2: parsed.country,
      nationalNumber: parsed.nationalNumber.toString(),
    };
  }

  return { iso2: fallbackIso2, nationalNumber: text.replace(/\D/g, '') };
};
