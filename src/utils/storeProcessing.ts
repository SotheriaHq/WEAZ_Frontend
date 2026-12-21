export const STORE_PROCESSING_TIME_LABELS: Record<string, string> = {
  '1-2': '1-2 business days',
  '3-5': '3-5 business days',
  '5-7': '5-7 business days',
  '7-14': '7-14 business days',
  '1-2-days': '1-2 days',
  '2-4': '2-4 days',
  '4-7': '4-7 days',
};

export const getStoreProcessingTimeLabel = (value?: string | null): string => {
  const normalized = String(value ?? '').trim();
  if (!normalized) return '';
  return STORE_PROCESSING_TIME_LABELS[normalized] ?? normalized;
};

const CUSTOM_ORDER_LEAD_TIME_MAX_DAYS: Record<string, number> = {
  '1-2': 2,
  '2-4': 4,
  '4-7': 7,
  '7-14': 7,
  '14-21': 7,
  '21-30': 7,
  '30-plus': 7,
};

export const getCustomOrderLeadTimeMaxDays = (value?: string | null): number | null =>
  CUSTOM_ORDER_LEAD_TIME_MAX_DAYS[String(value ?? '').trim()] ?? null;

export const deriveProductionLeadDaysFromStoreTime = (
  value?: string | null,
  fallback = '7',
): string => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return fallback;
  if (normalized.includes('plus')) {
    const firstNumber = Number(normalized.match(/\d+/)?.[0]);
    return Number.isFinite(firstNumber) && firstNumber > 0
      ? String(firstNumber)
      : fallback;
  }

  const numbers = normalized
    .match(/\d+/g)
    ?.map((entry) => Number(entry))
    .filter((entry) => Number.isFinite(entry) && entry > 0);

  if (!numbers?.length) return fallback;
  return String(Math.max(...numbers));
};
