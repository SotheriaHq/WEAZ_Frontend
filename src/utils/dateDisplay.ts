/**
 * One way to show a date on every page: 28 Dec 2026, day first with the
 * month in letters. Display only; stored dates, form inputs and exports keep
 * their own formats.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

type DateInput = string | number | Date | null | undefined;

const toDate = (value: DateInput): Date | null => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

type DisplayOptions = { year?: boolean; fallback?: string; timeZone?: string };

// Day, month and year as seen in the given time zone (the viewer's own when none is given).
const partsIn = (date: Date, timeZone?: string) => {
  if (!timeZone) return { day: date.getDate(), month: date.getMonth(), year: date.getFullYear() };
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { day: pick('day'), month: pick('month') - 1, year: pick('year') };
};

export function formatDisplayDate(value: DateInput, options: DisplayOptions = {}): string {
  const date = toDate(value);
  if (!date) return options.fallback ?? '';
  const { day, month, year } = partsIn(date, options.timeZone);
  const dayMonth = `${day} ${MONTHS[month]}`;
  return options.year === false ? dayMonth : `${dayMonth} ${year}`;
}

export function formatDisplayDateTime(value: DateInput, options: DisplayOptions = {}): string {
  const date = toDate(value);
  if (!date) return options.fallback ?? '';
  // Same clock as src/lib/dayTime.ts ("4:00 am"), so every page reads the time one way.
  const time = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, ...(options.timeZone ? { timeZone: options.timeZone } : {}) }).format(date);
  return `${formatDisplayDate(date, options)}, ${time}`;
}
