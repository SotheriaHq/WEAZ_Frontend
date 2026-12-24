import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CountryCode } from 'libphonenumber-js';
import UniversalSelect from '@/components/forms/UniversalSelect';
import {
  checkPhoneCompleteness,
  formatAsYouType,
  getDialCode,
  getExampleNationalNumber,
  PHONE_COUNTRIES,
  splitE164,
} from '@/utils/phoneCountries';

const COUNTRY_NAME_MIN_FIELD_WIDTH = 460;

const CountryFlag: React.FC<{ iso2: string; title?: string }> = ({
  iso2,
  title,
}) => (
  // eslint-disable-next-line threadly/no-raw-media-elements
  <img
    src={`/flags/${iso2.toLowerCase()}.svg`}
    alt=""
    title={title}
    loading="lazy"
    width={20}
    height={15}
    className="h-[15px] w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 dark:ring-white/15"
    onError={(event) => {
      event.currentTarget.style.visibility = 'hidden';
    }}
  />
);

const useElementWidth = (ref: React.RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    setWidth(node.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (typeof next === 'number') setWidth(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return width;
};

interface PhoneNumberFieldProps {
  label?: string;
  value: string;
  onChange: (e164OrPartial: string, isValid: boolean) => void;
  defaultCountry?: CountryCode;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  menuLayer?: 'dropdown' | 'modal';
  className?: string;
  labelClassName?: string;
  inputId?: string;
  alignedRow?: boolean;
}

const PhoneNumberField: React.FC<PhoneNumberFieldProps> = ({
  label = 'Phone Number',
  value,
  onChange,
  defaultCountry = 'NG',
  required = false,
  disabled = false,
  error,
  helperText,
  menuLayer = 'modal',
  className = '',
  labelClassName = 'text-sm font-semibold text-theme-secondary',
  inputId,
  alignedRow = false,
}) => {
  const initial = useMemo(
    () => splitE164(value, defaultCountry),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [iso2, setIso2] = useState<CountryCode>(initial.iso2);
  const [nationalNumber, setNationalNumber] = useState(initial.nationalNumber);
  const [touched, setTouched] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const fieldWidth = useElementWidth(fieldRef);
  const compactCountryLabel = fieldWidth < COUNTRY_NAME_MIN_FIELD_WIDTH;
  const dialCodeId = inputId ? `${inputId}-dial-code` : undefined;

  useEffect(() => {
    if (!nationalNumber && defaultCountry && defaultCountry !== iso2) {
      setIso2(defaultCountry);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultCountry]);

  const completeness = useMemo(
    () => checkPhoneCompleteness(nationalNumber, iso2),
    [nationalNumber, iso2],
  );

  const emit = (nextNational: string, nextIso2: CountryCode) => {
    const result = checkPhoneCompleteness(nextNational, nextIso2);
    onChange(
      result.e164 ??
        (nextNational ? `${getDialCode(nextIso2)}${nextNational}` : ''),
      result.isValid,
    );
  };

  const countryOptions = useMemo(
    () =>
      PHONE_COUNTRIES.map((country) => ({
        value: country.iso2,
        icon: <CountryFlag iso2={country.iso2} title={country.name} />,
        label: compactCountryLabel ? country.iso2 : country.name,
        description: compactCountryLabel
          ? `${country.name} · +${country.callingCode}`
          : `+${country.callingCode}`,
      })),
    [compactCountryLabel],
  );

  const placeholder = useMemo(
    () => getExampleNationalNumber(iso2) || 'Phone number',
    [iso2],
  );

  const showError =
    touched && !completeness.isEmpty && Boolean(completeness.error);
  const showRequired = touched && required && completeness.isEmpty;
  const visibleError = showError
    ? completeness.error
    : showRequired
      ? 'Phone number is required'
      : !touched
        ? error
        : undefined;

  return (
    <div ref={fieldRef} className={`space-y-2 w-full max-w-full overflow-hidden ${className}`}>
      {label ? (
        <label
          htmlFor={inputId}
          className={labelClassName}
        >
          {label}
          {required ? <span className="ml-0.5 text-red-500">*</span> : null}
        </label>
      ) : null}

      <div className={`flex ${alignedRow ? 'items-center' : 'items-start'} gap-2 w-full min-w-0`}>
        <div className={`${compactCountryLabel ? 'w-[6.75rem] whitespace-nowrap [&_button]:px-2.5' : 'w-[10rem]'} shrink-0 ${alignedRow ? '[&_button]:h-12' : ''}`}>
          <UniversalSelect
            value={iso2}
            onChange={(next) => {
              const nextIso2 = next as CountryCode;
              setIso2(nextIso2);
              setTouched(true);
              emit(nationalNumber, nextIso2);
            }}
            options={countryOptions}
            searchable
            searchPlaceholder="Search country or code…"
            emptyMessage="No matching country"
            disabled={disabled}
            menuLayer={menuLayer}
            fitContent={false}
          />
        </div>

        <div className="relative flex-1 min-w-0">
          {/*
            The dial code is derived, never typed. It is a `<span>` rather than
            a disabled input on purpose: a disabled input is still a tab stop in
            some browsers and reads to a screen reader as a field the user has
            failed to fill in, when in fact there is nothing here to fill in.
            The divider is what says "this part is not yours to edit" — the
            country picker to its left is where it changes.
          */}
          <span
            id={dialCodeId}
            className="pointer-events-none absolute left-0 top-1/2 flex h-6 -translate-y-1/2 items-center border-r border-gray-200 pl-3 pr-2 text-sm font-semibold tabular-nums text-gray-500 dark:border-white/10"
          >
            {getDialCode(iso2)}
          </span>
          <input
            id={inputId}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            aria-describedby={dialCodeId}
            disabled={disabled}
            value={formatAsYouType(nationalNumber, iso2)}
            placeholder={placeholder}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '');
              setNationalNumber(digits);
              setTouched(true);
              emit(digits, iso2);
            }}
            onBlur={() => setTouched(true)}
            className="form-field h-12 w-full rounded-2xl pr-2 text-sm"
            style={{
              paddingLeft: `${Math.max(3.25, getDialCode(iso2).length * 0.55 + 1.75)}rem`,
            }}
          />
        </div>
      </div>

      <div className="min-h-[1.25rem] mt-1 text-xs transition-opacity duration-150 flex items-start" aria-live="polite">
        {visibleError ? (
          <p role="alert" className="text-xs font-medium text-rose-500 dark:text-rose-400 leading-4">{visibleError}</p>
        ) : completeness.isValid ? (
          <p className="text-xs font-medium text-green-600 dark:text-green-400 leading-4">
            ✓ Valid number — saved as {completeness.e164}
          </p>
        ) : helperText ? (
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-4">{helperText}</p>
        ) : (
          <span className="invisible select-none pointer-events-none leading-4" aria-hidden="true">&nbsp;</span>
        )}
      </div>
    </div>
  );
};

export default PhoneNumberField;
