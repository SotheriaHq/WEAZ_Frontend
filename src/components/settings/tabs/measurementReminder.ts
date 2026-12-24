export const MEASUREMENT_REMINDER_GUIDANCE = 'Enter a whole number from 14 to 90 days.';

export const measurementReminderDays = (draft: string): number | null => {
  if (!/^\d+$/.test(draft)) return null;
  const days = Number(draft);
  return Number.isInteger(days) && days >= 14 && days <= 90 ? days : null;
};
