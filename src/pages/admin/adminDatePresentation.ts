const calendarFormat = new Intl.DateTimeFormat('en-GB', {day:'2-digit',month:'short',year:'numeric'});
const clockFormat = new Intl.DateTimeFormat('en-GB', {hour:'2-digit',minute:'2-digit',second:'2-digit'});

function validDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Format presentation only; both date and clock retain the viewer's local timezone. */
export function formatAdminCalendarDate(value?: string | null): string {
  const date = validDate(value);
  return date ? calendarFormat.format(date) : '—';
}

export function formatAdminDateTime(value?: string | null, fallback = '—'): string {
  const date = validDate(value);
  return date ? `${calendarFormat.format(date)}, ${clockFormat.format(date)}` : fallback;
}
