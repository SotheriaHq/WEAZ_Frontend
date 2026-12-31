import { useQuery } from '@tanstack/react-query';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import { QueueCancellationNotice, QueueReadMore } from '@/components/custom-orders/QueueCheckoutDisclosure';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { SizeFitApi } from '@/api/SizeFitApi';
import {
  customOrderConfigurationsApi,
  customOrdersBuyerApi,
  type CustomOrderChartFamily,
  type CustomOrderConfiguration,
  type PricePreviewResponse,
} from '@/api/CustomOrderApi';
import { createIdempotencyKey } from '@/api/idempotency';
import UniversalSelect from '@/components/forms/UniversalSelect';
import LocationCascadeSelect from '@/components/forms/LocationCascadeSelect';
import {
  locationService,
  LOCATION_FIELD_LABELS,
  type CountryOption,
  type StateOption,
} from '@/services/LocationService';
import { formatMeasurementLabel } from '@/components/custom-orders/customOrderFormatting';
import { DISPLAY_CHART_OPTIONS, PRICING_CHART_OPTIONS } from '@/lib/sizeCharts';
import type { SizeFitProfile } from '@/types/sizeFit';
import {
  loadCustomOrderAddressBook,
  removeCustomOrderAddress,
  upsertCustomOrderAddress,
  type CustomOrderSavedAddress,
} from '@/lib/customOrderAddressBook';
import { openCartDrawer } from '@/features/cartSlice';
import {
  isEmptyPhone,
  isValidPhone,
  normalizePhoneToE164,
  PHONE_INVALID_MESSAGE,
  PHONE_REQUIRED_MESSAGE,
  sanitizePhoneInput,
} from '@/utils/phoneNumber';
import { useSmartBack } from '@/hooks/useSmartBack';
import { formatDayTime } from '@/lib/dayTime';

export interface CustomOrderComposerPageProps {
  configurationIdOverride?: string | null;
  embedded?: boolean;
  onClose?: () => void;
  onOrderCreated?: (orderId: string) => void;
}

type RequiredMeasurementPoint = NonNullable<CustomOrderConfiguration['requiredMeasurementPoints']>[number];

const fieldLabel = (key: string) =>
  formatMeasurementLabel(key)
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());

const isWeightKey = (key: string) => key.toUpperCase().includes('WEIGHT');
const toInches = (cm: number) => cm / 2.54;
const toCentimeters = (inch: number) => inch * 2.54;
const round = (value: number) => Math.round(value * 100) / 100;
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

const normalizeMeasurementKey = (key: string) => String(key ?? '').trim().toUpperCase();

const normalizeMeasurementKeyList = (keys: string[] | null | undefined) =>
  Array.from(new Set((keys ?? []).map(normalizeMeasurementKey).filter(Boolean)));

const resolveBuyerRequiredMeasurementKeys = (
  configuration: CustomOrderConfiguration | null,
) => {
  if (!configuration) return [];

  return normalizeMeasurementKeyList(
    configuration.resolvedRequiredMeasurementKeys?.length
      ? configuration.resolvedRequiredMeasurementKeys
      : [
          ...(configuration.requiredMeasurementKeys ?? []),
          ...(configuration.requiredMeasurementPoints ?? []).map((point) => point.key),
        ],
  );
};

const convertDisplayToCm = (key: string, rawValue: string, unit: 'CM' | 'IN') => {
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) return NaN;
  if (unit === 'IN' && !isWeightKey(key)) return round(toCentimeters(parsed));
  return parsed;
};

const measurementGuidance = (
  key: string,
  point?: RequiredMeasurementPoint,
) => ({
  description:
    point?.description ||
    `${point?.label || fieldLabel(key)} measurement. Measure close to the body without pulling too tight.`,
  min: point?.minValueCm ?? 1,
  max: point?.maxValueCm ?? 300,
});

const formatCurrency = (value: number | undefined, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(Number(value ?? 0));

const inputClassName =
  'w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition dark:border-white/10 dark:bg-slate-950 dark:text-white';

const inputErrorClassName =
  'w-full rounded-2xl border border-rose-400 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition dark:border-rose-500/60 dark:bg-slate-950 dark:text-white';

const DELIVERY_FIELD_ORDER = [
  'customerName',
  'contactEmail',
  'contactPhone',
  'street',
  'city',
  'stateRegion',
  'country',
] as const;

type DeliveryFieldKey = (typeof DELIVERY_FIELD_ORDER)[number];

const DELIVERY_FIELD_LABELS: Record<DeliveryFieldKey, string> = {
  customerName: 'Customer name',
  contactEmail: 'Email',
  contactPhone: 'Phone',
  street: 'Street',
  city: 'City',
  stateRegion: 'State',
  country: 'Country',
};

const deliveryFieldDomId = (field: DeliveryFieldKey) => 'custom-order-delivery-' + field;

const buildMeasurementSignature = (values: Record<string, number>) =>
  JSON.stringify(
    Object.entries(values)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => [key, Number(value)]),
  );

const parseStoredMeasurement = (raw: unknown) => {
  const normalized = Number(
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>).value
      : raw,
  );
  return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
};

const CustomOrderComposerPage: React.FC<CustomOrderComposerPageProps> = ({
  configurationIdOverride,
  embedded = false,
  onClose,
  onOrderCreated,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const smartBack = useSmartBack();
  const [searchParams] = useSearchParams();
  const profile = useSelector((state: RootState) => state.user.profile);

  const [configuration, setConfiguration] = useState<CustomOrderConfiguration | null>(null);
  const [preview, setPreview] = useState<PricePreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [measurementValues, setMeasurementValues] = useState<Record<string, string>>({});
  const [lengthUnit, setLengthUnit] = useState<'CM' | 'IN'>('CM');
  const [customerName, setCustomerName] = useState('');
  const [contactEmail, setContactEmail] = useState(profile?.email ?? '');
  const [contactPhone, setContactPhone] = useState(profile?.phoneNumber ?? '');
  const [street, setStreet] = useState((profile as any)?.address ?? profile?.address ?? '');
  const [city, setCity] = useState((profile as any)?.city ?? profile?.brandCity ?? '');
  const [stateRegion, setStateRegion] = useState((profile as any)?.state ?? profile?.brandState ?? '');
  const [country, setCountry] = useState((profile as any)?.country ?? profile?.brandCountry ?? 'Nigeria');
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [states, setStates] = useState<StateOption[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [rushSelected, setRushSelected] = useState(false);
  const [queueJumpSelected, setQueueJumpSelected] = useState(false);
  const intake = useQuery({ queryKey: ['custom-order-intake', configuration?.brandId], queryFn: () => customOrderQueueApi.brand(configuration!.brandId), enabled: Boolean(configuration?.brandId), staleTime: 15000 });
  // Paid priority needs currently confirmed intake and an explicit local choice.
  // An earlier paid preview must never become a hidden paid checkout intent.
  const priorityAvailable = !intake.isError && !intake.isFetching && intake.data?.intakeAllowed === true && intake.data.jumpAvailable === true;
  const priorityScopeKey = JSON.stringify([profile?.id, configuration?.id, configuration?.brandId]);
  const priorityAuthority = useRef({ scope: priorityScopeKey, generation: 0, available: false, selected: false });
  const priorityPreviewReceipt = useRef<{ generation: number; selected: boolean; preview: PricePreviewResponse } | null>(null);
  useLayoutEffect(() => {
    const previous = priorityAuthority.current;
    const reset = previous.scope !== priorityScopeKey || (previous.selected && !priorityAvailable);
    priorityAuthority.current = {
      scope: priorityScopeKey, available: priorityAvailable,
      generation: previous.generation + (reset ? 1 : 0),
      selected: reset ? false : previous.selected,
    };
    if (reset) {
      priorityPreviewReceipt.current = null;
      setQueueJumpSelected(false);
      setPreview(null);
    }
  }, [priorityScopeKey, priorityAvailable]);
  const selectQueuePriority = (next: boolean) => {
    const current = priorityAuthority.current;
    if ((next && !current.available) || current.selected === next) return;
    priorityAuthority.current = { ...current, selected: next, generation: current.generation + 1 };
    priorityPreviewReceipt.current = null;
    setQueueJumpSelected(next);
    setPreview(null);
  };
  const isCurrentPriorityIntent = (generation: number, selected: boolean) => {
    const current = priorityAuthority.current;
    return current.generation === generation && current.selected === selected && (!selected || current.available);
  };
  const [measurementConfirmed, setMeasurementConfirmed] = useState(false);
  const [measurementRecencyConfirmed, setMeasurementRecencyConfirmed] = useState(false);
  const [sizeFitProfile, setSizeFitProfile] = useState<SizeFitProfile | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<CustomOrderSavedAddress[]>([]);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [openAddressMenuId, setOpenAddressMenuId] = useState<string | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [displayChartFamily, setDisplayChartFamily] = useState<CustomOrderChartFamily>('UK');
  const [pricingChartFamily, setPricingChartFamily] = useState<CustomOrderChartFamily>('HYBRID_UK_NIGERIA');
  const [noDirectMatchAcknowledged, setNoDirectMatchAcknowledged] = useState(false);

  const [deliveryFieldErrors, setDeliveryFieldErrors] = useState<
    Partial<Record<DeliveryFieldKey, string>>
  >({});

  const createKeyRef = useRef(createIdempotencyKey());
  const configurationId = configurationIdOverride ?? searchParams.get('configurationId');

  const dismissEmbeddedComposer = useCallback(() => {
    if (embedded) {
      onClose?.();
    }
  }, [embedded, onClose]);

  useEffect(() => {
    setCustomerName([profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim());
  }, [profile?.firstName, profile?.lastName]);

  const contactSeededRef = useRef(false);
  useEffect(() => {
    if (contactSeededRef.current || !profile) return;
    contactSeededRef.current = true;
    setContactEmail((current: string) => current.trim() || profile.email || '');
    setContactPhone((current: string) => current.trim() || profile.phoneNumber || '');
    setStreet((current: string) => current.trim() || (profile as any)?.address || profile.address || '');
    setCountry((current: string) => current.trim() || (profile as any)?.country || profile.brandCountry || 'Nigeria');
    setStateRegion((current: string) => current.trim() || (profile as any)?.state || profile.brandState || '');
    setCity((current: string) => current.trim() || (profile as any)?.city || profile.brandCity || '');
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    setLoadingLocations(true);
    void locationService.getCountries().then((data) => {
      if (cancelled) return;
      setCountries(data);
      setLoadingLocations(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!country) {
      setStates([]);
      return;
    }
    setLoadingLocations(true);
    const iso2 = countries.find((c) => c.name === country)?.iso2;
    void locationService.getStates(country, iso2).then((data) => {
      if (cancelled) return;
      setStates(data);
      setLoadingLocations(false);
    });
    return () => {
      cancelled = true;
    };
  }, [country, countries]);

  useEffect(() => {
    let cancelled = false;
    if (!country || !stateRegion) {
      setCities([]);
      return;
    }
    setLoadingLocations(true);
    void locationService.getCities(country, stateRegion).then((data) => {
      if (cancelled) return;
      setCities(data);
      setLoadingLocations(false);
    });
    return () => {
      cancelled = true;
    };
  }, [country, stateRegion]);

  const withCurrent = useCallback(
    (options: { value: string; label: string }[], current: string) => {
      const trimmed = current.trim();
      if (!trimmed || options.some((option) => option.value === trimmed)) {
        return options;
      }
      return [{ value: trimmed, label: trimmed }, ...options];
    },
    [],
  );

  const countryOptions = useMemo(
    () =>
      withCurrent(
        countries.map((entry) => ({ value: entry.name, label: entry.name })),
        country,
      ),
    [countries, country, withCurrent],
  );

  const stateOptions = useMemo(
    () =>
      withCurrent(
        states.map((entry) => ({ value: entry.name, label: entry.name })),
        stateRegion,
      ),
    [states, stateRegion, withCurrent],
  );

  const cityOptions = useMemo(
    () =>
      withCurrent(
        cities.map((entry) => ({ value: entry, label: entry })),
        city,
      ),
    [cities, city, withCurrent],
  );

  const applySavedAddress = useCallback((address: CustomOrderSavedAddress) => {
    setCustomerName(address.customerName);
    setContactEmail(address.contactEmail);
    setContactPhone(address.contactPhone);
    setStreet(address.street);
    setCity(address.city);
    setStateRegion(address.state);
    setCountry(address.country);
    setEditingAddressId(address.id);
    setOpenAddressMenuId(null);
    setShowAddressForm(false);
  }, []);

  // A locked price includes delivery to one city and state. When those change, the old lock no longer applies.
  const deliveryAddressKey = JSON.stringify([String(city).trim(), String(stateRegion).trim(), String(country).trim()]);
  const lockedAddressKey = useRef<string | null>(null);
  useEffect(() => {
    if (lockedAddressKey.current !== null && lockedAddressKey.current !== deliveryAddressKey) {
      lockedAddressKey.current = null;
      setPreview(null);
    }
  }, [deliveryAddressKey, preview]);

  useEffect(() => {
    const stored = loadCustomOrderAddressBook(profile?.id);
    setSavedAddresses(stored);
    if (stored[0]) {
      applySavedAddress(stored[0]);
      setShowAddressForm(false);
    } else {
      setShowAddressForm(true);
    }
  }, [applySavedAddress, profile?.id]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      try {
        const resolvedConfiguration = configurationId
          ? await customOrderConfigurationsApi.getById(configurationId)
          : null;

        if (!active) return;
        setConfiguration(resolvedConfiguration);

        try {
          const preference = await customOrdersBuyerApi.getDisplayChartPreference();
          if (active) setDisplayChartFamily(preference.displayChartFamily);
        } catch {
          // Keep default preference.
        }

        const buyerRequiredKeys = resolveBuyerRequiredMeasurementKeys(resolvedConfiguration);

        if (buyerRequiredKeys.length) {
          try {
            const sizeFit = await SizeFitApi.getMyProfile();
            if (!active) return;
            setSizeFitProfile(sizeFit);
            setLengthUnit(sizeFit.preferredLengthUnit ?? 'CM');

            const nextValues = buyerRequiredKeys.reduce<Record<string, string>>(
              (accumulator, key) => {
                const normalized = parseStoredMeasurement(
                  (sizeFit.measurements as Record<string, unknown> | undefined)?.[key],
                );
                if (normalized == null) return accumulator;
                accumulator[key] =
                  (sizeFit.preferredLengthUnit ?? 'CM') === 'IN' && !isWeightKey(key)
                    ? String(round(toInches(normalized)))
                    : String(normalized);
                return accumulator;
              },
              {},
            );

            setMeasurementValues(nextValues);
            // Saved numbers are only a starting point; the shopper ticks the box.
            setMeasurementConfirmed(false);

            const lastUpdatedAt = sizeFit.lastUpdatedAt
              ? new Date(sizeFit.lastUpdatedAt).getTime()
              : NaN;
            setMeasurementRecencyConfirmed(
              Number.isFinite(lastUpdatedAt) && Date.now() - lastUpdatedAt <= FOURTEEN_DAYS_MS,
            );
          } catch {
            if (!active) return;
            setSizeFitProfile(null);
            setMeasurementRecencyConfirmed(false);
          }
        } else {
          setSizeFitProfile(null);
          setMeasurementRecencyConfirmed(false);
        }
      } catch (error: any) {
        if (!active) return;
        toast.error(
          error?.response?.data?.message || 'Unable to load custom-order configuration',
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [configurationId]);

  const requiredMeasurementKeys = useMemo(
    () => resolveBuyerRequiredMeasurementKeys(configuration),
    [configuration],
  );

  const measurementPointByKey = useMemo(
    () =>
      new Map(
        (configuration?.requiredMeasurementPoints ?? []).map((point) => [
          normalizeMeasurementKey(point.key),
          point,
        ]),
      ),
    [configuration?.requiredMeasurementPoints],
  );

  const getMeasurementLabel = useCallback(
    (key: string) => measurementPointByKey.get(normalizeMeasurementKey(key))?.label || fieldLabel(key),
    [measurementPointByKey],
  );

  const getMeasurementGuidance = useCallback(
    (key: string) => measurementGuidance(key, measurementPointByKey.get(normalizeMeasurementKey(key))),
    [measurementPointByKey],
  );

  const missingMeasurements = useMemo(
    () =>
      requiredMeasurementKeys.filter((key) => {
        const value = convertDisplayToCm(key, measurementValues[key] ?? '', lengthUnit);
        return !(Number.isFinite(value) && value > 0);
      }),
    [lengthUnit, measurementValues, requiredMeasurementKeys],
  );

  const outOfRangeMeasurements = useMemo(
    () =>
      requiredMeasurementKeys.filter((key) => {
        const value = convertDisplayToCm(key, measurementValues[key] ?? '', lengthUnit);
        if (!Number.isFinite(value) || value <= 0) return false;
        const range = getMeasurementGuidance(key);
        return value < range.min || value > range.max;
      }),
    [getMeasurementGuidance, lengthUnit, measurementValues, requiredMeasurementKeys],
  );

  const shippingAddress = useMemo(
    () => ({ street, city, state: stateRegion, country }),
    [city, country, stateRegion, street],
  );

  const contactInfo = useMemo(
    () => ({
      email: contactEmail,
      phone: normalizePhoneToE164(contactPhone) ?? contactPhone.trim(),
    }),
    [contactEmail, contactPhone],
  );

  const measurementPayload = useMemo(
    () =>
      requiredMeasurementKeys.reduce<Record<string, number>>((accumulator, key) => {
        const parsed = convertDisplayToCm(key, measurementValues[key] ?? '', lengthUnit);
        if (Number.isFinite(parsed) && parsed > 0) accumulator[key] = parsed;
        return accumulator;
      }, {}),
    [lengthUnit, measurementValues, requiredMeasurementKeys],
  );

  const hasPrefilledMeasurements = useMemo(
    () => Object.keys(measurementPayload).length > 0,
    [measurementPayload],
  );

  const currentMeasurementSignature = useMemo(
    () => buildMeasurementSignature(measurementPayload),
    [measurementPayload],
  );

  const savedMeasurementSignature = useMemo(() => {
    const savedMeasurements =
      sizeFitProfile?.measurements && typeof sizeFitProfile.measurements === 'object'
        ? (sizeFitProfile.measurements as Record<string, unknown>)
        : {};

    const normalized = requiredMeasurementKeys.reduce<Record<string, number>>((accumulator, key) => {
      const value = parseStoredMeasurement(savedMeasurements[key]);
      if (value != null) accumulator[key] = value;
      return accumulator;
    }, {});

    return buildMeasurementSignature(normalized);
  }, [requiredMeasurementKeys, sizeFitProfile?.measurements]);

  const needsMeasurementProfileSave = useMemo(
    () =>
      currentMeasurementSignature !== savedMeasurementSignature ||
      (sizeFitProfile?.preferredLengthUnit ?? 'CM') !== lengthUnit,
    [
      currentMeasurementSignature,
      lengthUnit,
      savedMeasurementSignature,
      sizeFitProfile?.preferredLengthUnit,
    ],
  );

  const measurementsLastUpdatedAtMs = useMemo(() => {
    if (!sizeFitProfile?.lastUpdatedAt) return null;
    const parsed = new Date(sizeFitProfile.lastUpdatedAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [sizeFitProfile?.lastUpdatedAt]);

  const needsMeasurementReviewPrompt = useMemo(() => {
    if (!Object.keys(measurementPayload).length) return false;
    if (!measurementsLastUpdatedAtMs) return true;
    return Date.now() - measurementsLastUpdatedAtMs > FOURTEEN_DAYS_MS;
  }, [measurementPayload, measurementsLastUpdatedAtMs]);

  useEffect(() => {
    if (!needsMeasurementReviewPrompt) {
      setMeasurementRecencyConfirmed(true);
    }
  }, [needsMeasurementReviewPrompt]);

  const currentAddressDraft = useMemo(
    () => ({
      id: editingAddressId ?? undefined,
      customerName: customerName.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: normalizePhoneToE164(contactPhone) ?? contactPhone.trim(),
      street: street.trim(),
      city: city.trim(),
      state: stateRegion.trim(),
      country: country.trim() || 'Nigeria',
      updatedAt: new Date().toISOString(),
    }),
    [
      city,
      contactEmail,
      contactPhone,
      country,
      customerName,
      editingAddressId,
      stateRegion,
      street,
    ],
  );

  const isCurrentAddressComplete = useMemo(
    () =>
      Boolean(
        currentAddressDraft.customerName &&
          currentAddressDraft.contactEmail &&
          currentAddressDraft.contactPhone &&
          currentAddressDraft.street &&
          currentAddressDraft.city &&
          currentAddressDraft.state,
      ),
    [currentAddressDraft],
  );

  const persistMeasurementProfile = useCallback(async () => {
    if (!Object.keys(measurementPayload).length || !needsMeasurementProfileSave) {
      return sizeFitProfile;
    }

    const updated = await SizeFitApi.updateProfile({
      measurements: measurementPayload,
      preferredLengthUnit: lengthUnit,
    });
    setSizeFitProfile(updated);
    return updated;
  }, [lengthUnit, measurementPayload, needsMeasurementProfileSave, sizeFitProfile]);

  const handleLengthUnitChange = (nextUnit: 'CM' | 'IN') => {
    if (nextUnit === lengthUnit) return;
    setMeasurementValues((current) => {
      const converted: Record<string, string> = { ...current };
      for (const key of requiredMeasurementKeys) {
        if (isWeightKey(key)) continue;
        const parsed = Number(current[key]);
        if (!Number.isFinite(parsed)) continue;
        converted[key] =
          nextUnit === 'IN'
            ? String(round(toInches(parsed)))
            : String(round(toCentimeters(parsed)));
      }
      return converted;
    });
    setLengthUnit(nextUnit);
  };

  const handlePreview = async () => {
    if (!configuration) return;
    const priority = priorityAuthority.current;
    if (priority.selected !== queueJumpSelected || !isCurrentPriorityIntent(priority.generation, priority.selected)) {
      toast.error('Paid priority availability changed. Lock a new preview before continuing.');
      return;
    }
    if (missingMeasurements.length > 0) {
      toast.error(`Add all ${missingMeasurements.length} required measurements before previewing.`);
      return;
    }
    if (outOfRangeMeasurements.length > 0) {
      toast.error('Review the highlighted measurements before locking the preview.');
      return;
    }
    if (needsMeasurementReviewPrompt && !measurementRecencyConfirmed) {
      toast.error('Review and confirm that these measurements are current within the last 14 days.');
      return;
    }
    if (!measurementConfirmed) {
      toast.error('Tick the box to confirm your measurements first.');
      return;
    }

    setSubmitting(true);
    try {
      await persistMeasurementProfile();
      if (!isCurrentPriorityIntent(priority.generation, priority.selected)) return;
      const data = await customOrdersBuyerApi.previewPrice({
        configurationId: configuration.id,
        configurationVersionId: configuration.versions?.[0]?.id,
        measurementValues: measurementPayload,
        rushSelected,
        queueJumpSelected: priority.selected,
        shippingAddress,
        pricingChartFamily,
        displayChartFamily,
        resolverPolicy: 'MAX_OF_BOTH',
      });
      if (!isCurrentPriorityIntent(priority.generation, priority.selected)) return;
      priorityPreviewReceipt.current = { generation: priority.generation, selected: priority.selected, preview: data };
      setPreview(data);
      lockedAddressKey.current = deliveryAddressKey;
      if (data.quoteStatus === 'MANUAL_QUOTE_REQUIRED') {
        toast.error('This measurement profile requires manual quote review before payment.');
      } else {
        toast.success('Price preview locked. Add this custom request to your bag when ready.');
      }

      void customOrdersBuyerApi.updateDisplayChartPreference({
        displayChartFamily,
        updatedAtMs: Date.now(),
      });
    } catch (error: any) {
      if (!isCurrentPriorityIntent(priority.generation, priority.selected)) return;
      toast.error(error?.response?.data?.message || 'Unable to calculate custom-order preview');
    } finally {
      setSubmitting(false);
    }
  };

  const collectDeliveryFieldErrors = useCallback(() => {
    const errors: Partial<Record<DeliveryFieldKey, string>> = {};
    const requiredText: Array<[DeliveryFieldKey, string]> = [
      ['customerName', customerName],
      ['contactEmail', contactEmail],
      ['street', street],
      ['city', city],
      ['stateRegion', stateRegion],
      ['country', country],
    ];
    for (const [field, value] of requiredText) {
      if (!value.trim()) {
        errors[field] = DELIVERY_FIELD_LABELS[field] + ' is required';
      }
    }
    if (isEmptyPhone(contactPhone)) errors.contactPhone = PHONE_REQUIRED_MESSAGE;
    else if (!isValidPhone(contactPhone)) errors.contactPhone = PHONE_INVALID_MESSAGE;
    return errors;
  }, [customerName, contactEmail, contactPhone, street, city, stateRegion, country]);

  const revealFirstDeliveryError = useCallback(
    (errors: Partial<Record<DeliveryFieldKey, string>>) => {
      const first = DELIVERY_FIELD_ORDER.find((field) => errors[field]);
      if (!first) return;
      setShowAddressForm(true);
      window.requestAnimationFrame(() => {
        const element = document.getElementById(deliveryFieldDomId(first));
        if (!element) return;
        if (typeof element.scrollIntoView === 'function') {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        (element as HTMLInputElement).focus({ preventScroll: true });
      });
    },
    [],
  );

  const clearDeliveryFieldError = useCallback((field: DeliveryFieldKey) => {
    setDeliveryFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }, []);

  const renderDeliveryField = (
    field: DeliveryFieldKey,
    value: string,
    onChange: (next: string) => void,
    options?: { wide?: boolean; inputMode?: 'tel' },
  ) => {
    const error = deliveryFieldErrors[field];
    const domId = deliveryFieldDomId(field);
    return (
      <label className={options?.wide ? 'block md:col-span-2' : 'block'}>
        <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {DELIVERY_FIELD_LABELS[field]}
        </span>
        <input
          id={domId}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            clearDeliveryFieldError(field);
          }}
          inputMode={options?.inputMode}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? domId + '-error' : undefined}
          className={error ? inputErrorClassName : inputClassName}
        />
        {error ? (
          <span
            id={domId + '-error'}
            className="mt-2 block text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {error}
          </span>
        ) : null}
      </label>
    );
  };

  const handleCreateOrder = async () => {
    if (submitting) return;
    if (!configuration) return;
    if (!preview) {
      toast.error('Create a price preview before placing the custom order.');
      return;
    }
    const priority = priorityPreviewReceipt.current;
    if (!priority || priority.preview !== preview || priority.selected !== queueJumpSelected ||
        !isCurrentPriorityIntent(priority.generation, priority.selected)) {
      toast.error('Paid priority availability changed. Lock a new preview before continuing.');
      return;
    }
    if (preview.quoteStatus === 'MANUAL_QUOTE_REQUIRED') {
      toast.error('Manual quote review is pending. This request cannot be added to your bag yet.');
      return;
    }
    if (!preview.checkoutIntentId) {
      toast.error('Price preview is not locked yet.');
      return;
    }
    if (preview.noDirectMatch && !noDirectMatchAcknowledged) {
      toast.error('Acknowledge the no-direct-match guidance before creating this order.');
      return;
    }
    if (needsMeasurementReviewPrompt && !measurementRecencyConfirmed) {
      toast.error('Review and confirm that these measurements are current within the last 14 days.');
      return;
    }
    const deliveryErrors = collectDeliveryFieldErrors();
    setDeliveryFieldErrors(deliveryErrors);
    const deliveryErrorCount = Object.keys(deliveryErrors).length;
    if (deliveryErrorCount > 0) {
      toast.error(
        deliveryErrorCount === 1
          ? String(Object.values(deliveryErrors)[0])
          : 'Complete the delivery and contact information first. ' +
            deliveryErrorCount +
            ' fields need attention.',
      );
      revealFirstDeliveryError(deliveryErrors);
      return;
    }

    setSubmitting(true);
    let createdOrderId: string | null = null;
    let checkoutIntentId: string | null = null;
    try {
      const submission = await customOrdersBuyerApi.create({
        checkoutIntentId: preview.checkoutIntentId,
        previousOrderId: searchParams.get('previousOrderId') ?? undefined,
        configurationId: configuration.id,
        configurationVersionId: preview.configurationVersionId,
        measurementValues: measurementPayload,
        rushSelected,
        queueJumpSelected: priority.selected,
        shippingAddress,
        contactInfo,
        customerName: customerName.trim(),
        idempotencyKey: createKeyRef.current,
        noDirectMatchAcknowledged,
      });
      createdOrderId = submission.customOrderId ?? null;
      checkoutIntentId = submission.checkoutIntentId;

      const nextAddresses = upsertCustomOrderAddress(profile?.id, currentAddressDraft);
      setSavedAddresses(nextAddresses);
      if (nextAddresses[0]) setEditingAddressId(nextAddresses[0].id);

      if (createdOrderId) {
        dismissEmbeddedComposer();
        navigate(
          `/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(createdOrderId)}`,
        );
        onOrderCreated?.(createdOrderId);
        return;
      }

      if (!checkoutIntentId) {
        throw new Error('Checkout intent is missing after submission.');
      }
      toast.success('Custom order added to your bag. Continue checkout from your bag.');
      dismissEmbeddedComposer();
      dispatch(openCartDrawer());
      return;

    } catch (error: any) {
      const apiMessage: string = error?.response?.data?.message ?? '';

      if (apiMessage === 'CUSTOM_ORDER_DUPLICATE_IN_BAG') {
        toast.error('This custom request is already in your bag.');
        dismissEmbeddedComposer();
        dispatch(openCartDrawer());
        return;
      }

      if (/payload does not match/i.test(apiMessage)) {
        setPreview(null);
        toast.error('Something changed since you locked the price, such as your address. Lock the price again.');
        return;
      }

      if (
        apiMessage === 'CUSTOM_ORDER_CHECKOUT_INTENT_EXPIRED' ||
        apiMessage.includes('INTENT_EXPIRED')
      ) {
        setPreview(null);
        toast.error(
          'Your pricing lock expired before the order could be placed. Your measurements are still saved — tap "Lock price preview" to get a fresh price.',
        );
        return;
      }

      const fallbackMessage =
        createdOrderId
          ? 'Order was already placed. Open it to review the payment status.'
          : checkoutIntentId
            ? 'Custom order was added to your bag, but refresh failed. Open your bag to continue.'
            : 'Unable to add this custom order to your bag.';
      toast.error(apiMessage || fallbackMessage);
      if (createdOrderId) {
        navigate(
          `/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(createdOrderId)}`,
        );
        onOrderCreated?.(createdOrderId);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCurrentAddress = useCallback(() => {
    if (!isCurrentAddressComplete) {
      toast.error('Complete the delivery details before saving this address.');
      return;
    }

    const nextAddresses = upsertCustomOrderAddress(profile?.id, currentAddressDraft);
    setSavedAddresses(nextAddresses);
    if (nextAddresses[0]) setEditingAddressId(nextAddresses[0].id);
    setOpenAddressMenuId(null);
    setShowAddressForm(false);
    toast.success(editingAddressId ? 'Delivery address updated.' : 'Delivery address saved.');
  }, [
    currentAddressDraft,
    editingAddressId,
    isCurrentAddressComplete,
    profile?.id,
  ]);

  const handleStartNewAddress = useCallback(() => {
    setShowAddressForm(true);
    setEditingAddressId(null);
    setOpenAddressMenuId(null);
    setStreet('');
    setCity('');
    setStateRegion('');
    setCountry('Nigeria');
  }, []);

  const handleEditSavedAddress = useCallback((address: CustomOrderSavedAddress) => {
    setCustomerName(address.customerName);
    setContactEmail(address.contactEmail);
    setContactPhone(address.contactPhone);
    setStreet(address.street);
    setCity(address.city);
    setStateRegion(address.state);
    setCountry(address.country);
    setEditingAddressId(address.id);
    setOpenAddressMenuId(null);
    setShowAddressForm(true);
  }, []);

  const handleCancelAddressForm = useCallback(() => {
    setOpenAddressMenuId(null);
    if (editingAddressId) {
      const currentAddress = savedAddresses.find((address) => address.id === editingAddressId);
      if (currentAddress) {
        applySavedAddress(currentAddress);
        return;
      }
    }
    if (savedAddresses[0]) {
      applySavedAddress(savedAddresses[0]);
      return;
    }
    setShowAddressForm(true);
  }, [applySavedAddress, editingAddressId, savedAddresses]);

  const handleDeleteSavedAddress = useCallback(
    (addressId: string) => {
      const nextAddresses = removeCustomOrderAddress(profile?.id, addressId);
      setSavedAddresses(nextAddresses);
      setOpenAddressMenuId(null);
      if (editingAddressId === addressId) {
        setEditingAddressId(null);
        if (nextAddresses[0]) {
          applySavedAddress(nextAddresses[0]);
        } else {
          setShowAddressForm(true);
        }
      }
      toast.success('Delivery address removed.');
    },
    [applySavedAddress, editingAddressId, profile?.id],
  );

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-slate-500">Loading custom-order workspace...</div>;
  }

  if (!configuration) {
    return (
      <div className={embedded ? 'w-full px-2 py-2' : 'mx-auto max-w-3xl px-3 py-6 sm:px-4 sm:py-10'}>
        <div className="rounded-3xl border border-black/10 bg-white/80 p-5 sm:p-8 dark:border-white/10 dark:bg-white/5">
          <div className="text-lg font-semibold text-slate-900 dark:text-white">Choose a piece to have made for you</div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            A custom order starts from a design or product that offers one. Open it and press Custom Bag It, and your measurements and price come with it.
          </p>
          {!embedded ? (
            <button type="button" onClick={() => navigate('/runway')} className="mt-5 mr-3 rounded-full px-4 py-2 text-sm font-semibold wiez-lg-surface wiez-lg-interactive wiez-lg-regular wiez-lg-borderless wiez-lg-tone-brand">
              Browse designs
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (embedded) {
                onClose?.();
                return;
              }
              smartBack();
            }}
            className="mt-5 rounded-full px-4 py-2 text-sm font-semibold wiez-lg-surface wiez-lg-interactive wiez-lg-regular wiez-lg-borderless"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={embedded ? 'w-full px-2 py-2' : 'mx-auto max-w-6xl px-3 py-6 sm:px-4 sm:py-10'}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-600 dark:text-emerald-300">Custom Order</div>
          <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">{configuration.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Build the request, lock the price preview, then add this custom request to your bag.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (embedded) {
              onClose?.();
              return;
            }
            smartBack();
          }}
          className="flex items-center gap-1.5 rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-black/5 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5 transition-colors"
        >
          <span>←</span>
          <span>Back</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <section className="rounded-3xl border border-black/10 bg-white/80 p-4 sm:p-6 dark:border-white/10 dark:bg-white/5">
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Measurement profile</div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Only the measurement points this brand requested are shown here. Any new values you confirm will be saved back to your profile so you do not need to type them again next time.
            </p>
            <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
              <UniversalSelect
                size="sm"
                label="Length unit"
                value={lengthUnit}
                onChange={(value) => handleLengthUnitChange(value as 'CM' | 'IN')}
                options={[
                  { value: 'CM', label: 'Centimeters (cm)' },
                  { value: 'IN', label: 'Inches (in)' },
                ]}
                optionAllowWrap
                selectedAllowWrap
              />
              <UniversalSelect
                size="sm"
                label="Display chart"
                value={displayChartFamily}
                onChange={(value) => setDisplayChartFamily(value as CustomOrderChartFamily)}
                options={DISPLAY_CHART_OPTIONS}
                optionAllowWrap
                selectedAllowWrap
              />
              <div className="col-span-2 md:col-span-1">
                <UniversalSelect
                  size="sm"
                  label="Pricing chart"
                  value={pricingChartFamily}
                  onChange={(value) => setPricingChartFamily(value as CustomOrderChartFamily)}
                  options={PRICING_CHART_OPTIONS}
                  optionAllowWrap
                  selectedAllowWrap
                />
              </div>
            </div>
            {hasPrefilledMeasurements ? (
              <div className="mt-4 neu-recessed-card px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                <div className="font-semibold">Review saved fittings before checkout</div>
                <p className="mt-1">These numbers come from your saved measurements. Check them, then tick the box below before you lock the price.</p>
              </div>
            ) : null}
            {needsMeasurementReviewPrompt ? (
              <div className="mt-4 neu-recessed-card px-4 py-3 text-sm text-rose-900 dark:text-rose-100">
                <div className="font-semibold">Review measurements before checkout</div>
                <p className="mt-1">
                  {measurementsLastUpdatedAtMs
                    ? `Your saved profile was last updated on ${new Date(measurementsLastUpdatedAtMs).toLocaleDateString()}. Review or refresh these values before placing the order if that is older than 14 days.`
                    : 'There is no recent measurement-update timestamp on your profile yet. Review these values carefully before placing the order.'}
                </p>
              </div>
            ) : null}
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {requiredMeasurementKeys.map((key) => (
                <label key={key} className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{getMeasurementLabel(key)}</span>
                  <span className="mb-2 inline-flex rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300">Required by brand</span>
                  <span className="mb-2 block text-xs text-slate-500 dark:text-slate-400">
                    {getMeasurementGuidance(key).description} Expected range {lengthUnit === 'IN' && !isWeightKey(key) ? round(toInches(getMeasurementGuidance(key).min)) : getMeasurementGuidance(key).min} to {lengthUnit === 'IN' && !isWeightKey(key) ? round(toInches(getMeasurementGuidance(key).max)) : getMeasurementGuidance(key).max} {lengthUnit === 'IN' && !isWeightKey(key) ? 'in' : 'cm'}.
                  </span>
                  <input
                    value={measurementValues[key] ?? ''}
                    onChange={(event) => {
                      setMeasurementConfirmed(false);
                      if (needsMeasurementReviewPrompt) setMeasurementRecencyConfirmed(false);
                      setMeasurementValues((current) => ({ ...current, [key]: event.target.value }));
                    }}
                    inputMode="decimal"
                    placeholder="0"
                    className={inputClassName}
                  />
                  {outOfRangeMeasurements.includes(key) ? <span className="mt-2 block text-xs font-medium text-rose-600 dark:text-rose-300">Check this number. It’s outside the sizes we can use.</span> : null}
                </label>
              ))}
            </div>
            <label className="mt-5 flex items-start gap-3 rounded-2xl bg-black/[0.03] px-4 py-3 text-sm dark:bg-white/[0.04]">
              <input type="checkbox" checked={measurementConfirmed} onChange={(event) => setMeasurementConfirmed(event.target.checked)} />
              <span className="text-slate-700 dark:text-slate-200">I confirm these measurement values. The brand uses them for the price and to make the piece.</span>
            </label>
            {needsMeasurementReviewPrompt ? (
              <label className="mt-3 flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-100">
                <input type="checkbox" checked={measurementRecencyConfirmed} onChange={(event) => setMeasurementRecencyConfirmed(event.target.checked)} />
                <span>I confirm these measurements were reviewed and are still accurate within the last 14 days.</span>
              </label>
            ) : null}
          </section>

          <section className="rounded-3xl border border-black/10 bg-white/80 p-4 sm:p-6 dark:border-white/10 dark:bg-white/5">
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Delivery details</div>
            {/*
              The saved-address card only exists to let someone pick an address
              they saved earlier. With nothing saved there is nothing to pick, so
              it rendered as a header, a line of apology, and an "Add new address"
              button that opened a form already open below it. Hidden entirely in
              that state: every path that leaves the list empty (first visit,
              deleting the last one, cancelling with none saved) also opens the
              form, so the first address is still one screen away.
            */}
            {savedAddresses.length > 0 ? (
              <div className="mt-4 rounded-2xl bg-black/[0.03] p-3 sm:p-4 dark:bg-white/[0.04]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Saved delivery addresses</div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your most recently used address is selected first. Add a new one only when you need another saved delivery profile.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={handleStartNewAddress} className="rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black">Add new address</button>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {savedAddresses.map((address) => {
                    const isActive = editingAddressId === address.id;
                    return (
                      <div key={address.id} className={`relative neu-recessed-card p-3 transition-transform ${isActive ? 'scale-[1.01]' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <button type="button" aria-pressed={isActive} onClick={() => applySavedAddress(address)} className="flex-1 text-left">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{address.customerName}</div>
                            {isActive ? <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white"><span aria-hidden="true">✓ </span>This order goes here</div> : null}
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{address.street}, {address.city}, {address.state}</div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{address.contactPhone} · {address.contactEmail}</div>
                          </button>
                          <div className="relative">
                            <button type="button" onClick={() => setOpenAddressMenuId((current) => (current === address.id ? null : address.id))} className="min-h-[36px] min-w-[36px] rounded-full border border-black/10 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-white/10 dark:text-slate-300" aria-label="Open address actions">...</button>
                            {openAddressMenuId === address.id ? (
                              <div className="absolute right-0 top-10 z-10 w-36 rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-slate-950">
                                <button type="button" onClick={() => applySavedAddress(address)} className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">Use address</button>
                                <button type="button" onClick={() => handleEditSavedAddress(address)} className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">Edit</button>
                                <button type="button" onClick={() => handleDeleteSavedAddress(address.id)} className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10">Delete</button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
            {showAddressForm ? (
              <div className="mt-5 rounded-2xl bg-black/[0.03] p-3 sm:p-4 dark:bg-white/[0.04]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{editingAddressId ? 'Edit saved address' : 'Add new delivery address'}</div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Save this address for reuse or keep it as the active delivery profile for this order.</p>
                  </div>
                  {savedAddresses.length > 0 ? (
                    <button type="button" onClick={handleCancelAddressForm} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
                  ) : null}
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {renderDeliveryField('customerName', customerName, setCustomerName, { wide: true })}
                  {renderDeliveryField('contactEmail', contactEmail, setContactEmail)}
                  {renderDeliveryField('contactPhone', contactPhone, (next) => setContactPhone(sanitizePhoneInput(next)), { inputMode: 'tel' })}
                  {renderDeliveryField('street', street, setStreet, { wide: true })}
                  <div id={deliveryFieldDomId('country')} tabIndex={-1} className="md:col-span-2">
                    <UniversalSelect
                      label={LOCATION_FIELD_LABELS.country}
                      value={country}
                      onChange={(next) => {
                        setCountry(next);
                        clearDeliveryFieldError('country');
                        setStateRegion('');
                        setCity('');
                      }}
                      options={countryOptions}
                      placeholder={loadingLocations && countries.length === 0 ? 'Loading…' : 'Select country'}
                      searchable
                      searchPlaceholder="Search countries…"
                      emptyMessage="No matching country found"
                      menuLayer="modal"
                      className="w-full"
                      optionAllowWrap
                      selectedAllowWrap
                    />
                    {deliveryFieldErrors['country'] ? (
                      <span
                        id={deliveryFieldDomId('country') + '-error'}
                        className="mt-2 block text-xs font-medium text-rose-600 dark:text-rose-300"
                      >
                        {deliveryFieldErrors['country']}
                      </span>
                    ) : null}
                  </div>
                  <div id={deliveryFieldDomId('stateRegion')} tabIndex={-1}>
                    <LocationCascadeSelect
                      label={LOCATION_FIELD_LABELS.state}
                      value={stateRegion}
                      onChange={(next) => {
                        setStateRegion(next);
                        clearDeliveryFieldError('stateRegion');
                        setCity('');
                      }}
                      options={stateOptions}
                      parentValue={country}
                      parentPlaceholder="Select country first"
                      loading={loadingLocations}
                      placeholder="Select state / province"
                      searchPlaceholder="Search states or provinces…"
                      emptyMessage="No matching state or province found"
                      fallbackHint="We couldn't load the list for this country — type your state or province."
                      menuLayer="modal"
                    />
                    {deliveryFieldErrors['stateRegion'] ? (
                      <span
                        id={deliveryFieldDomId('stateRegion') + '-error'}
                        className="mt-2 block text-xs font-medium text-rose-600 dark:text-rose-300"
                      >
                        {deliveryFieldErrors['stateRegion']}
                      </span>
                    ) : null}
                  </div>
                  <div id={deliveryFieldDomId('city')} tabIndex={-1}>
                    <LocationCascadeSelect
                      label={LOCATION_FIELD_LABELS.city}
                      value={city}
                      onChange={(next) => {
                        setCity(next);
                        clearDeliveryFieldError('city');
                      }}
                      options={cityOptions}
                      parentValue={stateRegion}
                      parentPlaceholder="Select state first"
                      loading={loadingLocations}
                      placeholder="Select city / LGA"
                      searchPlaceholder="Search cities or LGAs…"
                      emptyMessage="No matching city or LGA found"
                      fallbackHint="We couldn't load the list for this state — type your city or LGA."
                      menuLayer="modal"
                    />
                    {deliveryFieldErrors['city'] ? (
                      <span
                        id={deliveryFieldDomId('city') + '-error'}
                        className="mt-2 block text-xs font-medium text-rose-600 dark:text-rose-300"
                      >
                        {deliveryFieldErrors['city']}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {savedAddresses.length > 0 ? (
                    <button type="button" onClick={handleCancelAddressForm} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">Use saved address only</button>
                  ) : null}
                  <button type="button" onClick={handleSaveCurrentAddress} className="rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black">{editingAddressId ? 'Update address' : 'Save address'}</button>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-black/10 bg-black/[0.02] px-4 py-5 text-sm text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                Delivery form is hidden while you use a saved address. Click <span className="font-semibold text-slate-900 dark:text-white">Add new address</span> to open the form again.
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-3xl border border-black/10 bg-white/80 p-4 sm:p-6 dark:border-white/10 dark:bg-white/5">
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Policy and delivery guidance</div>
            <dl className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start justify-between gap-4"><dt>Brand</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.brand?.name ?? 'Brand'}</dd></div>
              <div className="flex items-start justify-between gap-4"><dt>Production lead</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.productionLeadDays} days</dd></div>
              <div className="flex items-start justify-between gap-4"><dt>Delivery window</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.deliveryMinDays}-{configuration.deliveryMaxDays} days</dd></div>
              <div className="flex items-start justify-between gap-4"><dt>Revision policy</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.revisionPolicy}</dd></div>
              <div className="flex items-start justify-between gap-4"><dt>Return policy</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.returnPolicy}</dd></div>
              <div className="flex items-start justify-between gap-4"><dt>Defect policy</dt><dd className="text-right font-medium text-slate-900 dark:text-white">{configuration.defectPolicy}</dd></div>
            </dl>
            {configuration.buyerInstructionText ? <div className="mt-5 rounded-2xl bg-black/[0.04] p-4 text-sm text-slate-600 dark:bg-white/[0.04] dark:text-slate-300"><div className="mb-1 font-semibold text-slate-900 dark:text-white">Buyer instructions</div><p>{configuration.buyerInstructionText}</p></div> : null}
            <label className="mt-5 flex items-center gap-3 rounded-2xl bg-black/[0.03] px-4 py-3 text-sm dark:bg-white/[0.04]">
              <input type="checkbox" checked={rushSelected} disabled={!configuration.rushEnabled} onChange={(event) => setRushSelected(event.target.checked)} />
              <span className="text-slate-700 dark:text-slate-200">Rush production {configuration.rushEnabled ? <>(extra <span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(Number(configuration.rushFee ?? 0))}</span>)</> : '(not available)'}</span>
            </label>
          </section>

          <section className="border-t border-black/10 py-5 dark:border-white/10">
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Bag preview</div>
            {searchParams.get('previousOrderId') ? <p className="mt-3 text-sm font-medium">This is a new order at the current price and back of the queue. A separate payment is required; your previous refund continues independently.</p> : null}
            <div className="my-3 space-y-3 text-sm text-slate-700 dark:text-slate-200">
              {intake.isError || !intake.data ? <p role="status"><strong>Availability not confirmed.</strong> {intake.isError ? <>Please try again before continuing. <button type="button" className="queue-button" onClick={() => void intake.refetch()}>Retry</button></> : 'Production availability will be confirmed at checkout.'}</p>
                : !intake.data.intakeAllowed ? <p role="alert"><strong>Orders paused.</strong> This brand is not accepting new custom orders right now. Existing paid orders continue.</p>
                : <><p><strong>Accepting orders.</strong> Production availability will be confirmed at checkout.</p>
                  {Number.isSafeInteger(intake.data.counts?.PENDING) && Number.isSafeInteger(intake.data.counts?.UP_NEXT) && intake.data.counts.PENDING >= 0 && intake.data.counts.UP_NEXT >= 0 && Number.isSafeInteger(intake.data.counts.PENDING + intake.data.counts.UP_NEXT)
                    ? intake.data.counts.PENDING + intake.data.counts.UP_NEXT > 0 ? <p>The brand has <strong>{intake.data.counts.PENDING + intake.data.counts.UP_NEXT} {intake.data.counts.PENDING + intake.data.counts.UP_NEXT === 1 ? 'order' : 'orders'}</strong> waiting for production.</p> : <p>No orders are currently waiting for production.</p> : null}</>}
              {intake.data && !intake.isError && Number.isSafeInteger(intake.data.openOrderCount) && intake.data.openOrderCount > 0 ? <p>You already have <strong>{intake.data.openOrderCount} {intake.data.openOrderCount === 1 ? 'open order' : 'open orders'}</strong> with this brand. This is a separate order.</p> : null}
              <QueueReadMore />
              <p>Payment is taken at checkout and held by ARU while your order waits.</p>
              <QueueCancellationNotice />
              {intake.isError || intake.isFetching || !intake.data ? <p role="status">Paid priority availability not confirmed. {intake.isError ? 'Please try again before continuing.' : 'Production availability will be confirmed at checkout.'}</p>
                : priorityAvailable ? <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={queueJumpSelected} onChange={(event) => selectQueuePriority(event.target.checked)} /><span>Paid priority — <strong>20% of the garment subtotal</strong>. This is optional and cannot move your order ahead of an order already Up Next. This does not promise an immediate production slot.</span></label> : <p>Paid priority is unavailable. Only Aru and Igwe brands with paid jumps enabled can offer it.</p>}
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between"><span>Base production charge</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(Number(configuration.baseProductionCharge))}</span></div>
              {preview ? (
                <>
                  {preview.buyerPriceSummary ? (
                    <>
                      {(preview.buyerPriceSummary.fabricCharge ?? 0) > 0 && (
                        <div className="flex items-center justify-between"><span>Fabric charge</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.fabricCharge ?? 0, preview.currency)}</span></div>
                      )}
                      {(preview.buyerPriceSummary.rushFee ?? 0) > 0 && (
                        <div className="flex items-center justify-between"><span>Rush fee</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.rushFee ?? 0, preview.currency)}</span></div>
                      )}
                      <div className="flex items-center justify-between"><span>Garment subtotal</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.subtotal ?? preview.buyerPriceSummary.grandTotal, preview.currency)}</span></div>
                      <div className="flex flex-wrap items-center justify-between gap-2"><span>Paid jump fee</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.queueJumpFee ?? 0, preview.currency)}</span></div>
                      <div className="flex flex-wrap items-center justify-between gap-2"><span>VAT</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.vatAmount ?? 0, preview.currency)}</span></div>
                      <div className="flex items-center justify-between"><span>Shipping</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.shippingFee ?? 0, preview.currency)}</span></div>
                      <div className="flex items-center justify-between border-t border-black/10 pt-3 text-base dark:border-white/10"><span className="font-semibold text-slate-900 dark:text-white">Grand total</span><span className="money font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(preview.buyerPriceSummary.grandTotal, preview.currency)}</span></div>
                    </>
                  ) : null}
                  <div className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-200">
                    {preview.quoteStatus === 'MANUAL_QUOTE_REQUIRED' ? 'Manual quote is required. Brand/admin review must decide this request before payment can begin.' : `Price lock ends ${formatDayTime(preview.priceLockExpiresAt)}.`}
                    {preview.noDirectMatch ? <div className="mt-2">No direct size label match was found. {preview.conversionGuidance ?? 'Nearest band guidance has been applied.'}</div> : null}
                  </div>
                  {preview.noDirectMatch ? (
                    <label className="rounded-2xl border border-amber-300/60 bg-amber-50 px-3 py-3 text-xs text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-100">
                      <span className="flex items-start gap-2"><input type="checkbox" checked={noDirectMatchAcknowledged} onChange={(event) => setNoDirectMatchAcknowledged(event.target.checked)} /><span>I acknowledge this conversion used nearest-band guidance and accept the displayed chart mapping.</span></span>
                    </label>
                  ) : null}
                </>
              ) : <div className="rounded-2xl bg-black/[0.04] px-4 py-3 text-xs dark:bg-white/[0.04]">Generate a preview to lock the buyer-facing price before placing the order.</div>}
            </div>
            <div className="mt-5 space-y-3">
              <button type="button" onClick={handlePreview} disabled={submitting} className="w-full rounded-full border border-black/10 px-4 py-3 text-sm font-semibold text-slate-800 disabled:opacity-60 dark:border-white/10 dark:text-white">{submitting ? 'Calculating preview...' : 'Lock price preview'}</button>
              <button type="button" onClick={handleCreateOrder} disabled={submitting || !preview || preview.quoteStatus === 'MANUAL_QUOTE_REQUIRED'} className="w-full rounded-full bg-emerald-500 px-4 py-3 text-sm font-semibold text-black disabled:opacity-60">
                {submitting ? 'Adding to bag...' : preview?.checkoutIntentId ? 'Add custom order to bag' : 'Create custom order'}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {preview?.checkoutIntentId
                  ? 'Your price is locked. Add this custom request to your bag, then pay from bag checkout.'
                  : 'Lock the price preview above, then add this custom request to your bag.'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default CustomOrderComposerPage;
