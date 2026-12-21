
export type NotificationSectionKey =
  | 'highlights'
  | 'last3days'
  | 'last7days'
  | 'last30days'
  | 'older';

const DAY_MS = 24 * 60 * 60 * 1000;

export const NOTIFICATION_SECTION_MAX_AGE_MS: Record<
  Exclude<NotificationSectionKey, 'older'>,
  number
> = {
  highlights: DAY_MS,
  last3days: 3 * DAY_MS,
  last7days: 7 * DAY_MS,
  last30days: 30 * DAY_MS,
};

export const NOTIFICATION_SECTION_ORDER: readonly NotificationSectionKey[] = [
  'highlights',
  'last3days',
  'last7days',
  'last30days',
  'older',
];

export const NOTIFICATION_SECTION_LABELS: Record<NotificationSectionKey, string> = {
  highlights: 'Today',
  last3days: 'Last 3 days',
  last7days: 'Last 7 days',
  last30days: 'Last 30 days',
  older: 'Older',
};

export const OLDER_SECTION_INITIAL_COUNT = 5;
export const OLDER_SECTION_STEP_COUNT = 10;

export function resolveNotificationSection(
  createdAt: string | number | Date | null | undefined,
  now: number = Date.now(),
): NotificationSectionKey {
  const timestamp =
    createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt ?? NaN).getTime();

  if (!Number.isFinite(timestamp)) return 'highlights';

  const age = now - timestamp;
  if (age < NOTIFICATION_SECTION_MAX_AGE_MS.highlights) return 'highlights';
  if (age < NOTIFICATION_SECTION_MAX_AGE_MS.last3days) return 'last3days';
  if (age < NOTIFICATION_SECTION_MAX_AGE_MS.last7days) return 'last7days';
  if (age < NOTIFICATION_SECTION_MAX_AGE_MS.last30days) return 'last30days';
  return 'older';
}

export interface NotificationSection<T> {
  key: NotificationSectionKey;
  label: string;
  items: T[];
}

export function groupNotificationsBySection<T extends { createdAt: string }>(
  items: readonly T[],
  now: number = Date.now(),
): NotificationSection<T>[] {
  const buckets = new Map<NotificationSectionKey, T[]>();

  for (const item of items) {
    const key = resolveNotificationSection(item.createdAt, now);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(item);
    else buckets.set(key, [item]);
  }

  return NOTIFICATION_SECTION_ORDER.filter((key) => (buckets.get(key)?.length ?? 0) > 0).map(
    (key) => ({
      key,
      label: NOTIFICATION_SECTION_LABELS[key],
      items: buckets.get(key) as T[],
    }),
  );
}
