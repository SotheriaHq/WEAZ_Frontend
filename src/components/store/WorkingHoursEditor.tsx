import Switch from '@/components/ui/Switch';
import React, { useId, useMemo, useState } from 'react';
import UniversalSelect from '@/components/forms/UniversalSelect';
import type {
  DaySchedule,
  WeekdayKey,
  WorkingHoursSchedule,
} from '@/api/StoreApi';

const DAYS: Array<{ key: WeekdayKey; label: string }> = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

const openDay = (): DaySchedule => ({ open: '09:00', close: '18:00', closed: false });
const closedDay = (): DaySchedule => ({ open: '09:00', close: '18:00', closed: true });

export const DEFAULT_WORKING_HOURS: WorkingHoursSchedule = {
  monday: openDay(),
  tuesday: openDay(),
  wednesday: openDay(),
  thursday: openDay(),
  friday: openDay(),
  saturday: openDay(),
  sunday: closedDay(),
};

export function resolveDefaultTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || 'Africa/Lagos';
  } catch {
    return 'Africa/Lagos';
  }
}

const CURATED_TIMEZONES = [
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Abidjan',
  'Africa/Nairobi',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Casablanca',
  'Europe/London',
  'America/New_York',
];

function timezoneOptions(current: string) {
  let all: string[] = CURATED_TIMEZONES;
  try {
    const supported = (Intl as any).supportedValuesOf?.('timeZone') as
      | string[]
      | undefined;
    if (Array.isArray(supported) && supported.length > 0) all = supported;
  } catch {
    /* fall back to curated */
  }
  const set = new Set(all);
  if (current) set.add(current);
  return Array.from(set).map((tz) => ({ value: tz, label: tz.replace(/_/g, ' ') }));
}

export function isWorkingHoursValid(schedule: WorkingHoursSchedule): boolean {
  let openCount = 0;
  for (const { key } of DAYS) {
    const day = schedule[key];
    if (!day || day.closed) continue;
    openCount += 1;
    if (!day.open || !day.close || day.close <= day.open) return false;
  }
  return openCount > 0;
}

interface WorkingHoursEditorProps {
  value: WorkingHoursSchedule;
  timezone: string;
  onChange: (next: { workingHours: WorkingHoursSchedule; timezone: string }) => void;
  disabled?: boolean;
}

const WorkingHoursEditor: React.FC<WorkingHoursEditorProps> = ({
  value,
  timezone,
  onChange,
  disabled,
}) => {
  const daySwitchId = useId();
  const [editingDay, setEditingDay] = useState<WeekdayKey | null>(null);
  const tzOptions = useMemo(() => timezoneOptions(timezone), [timezone]);

  const setDay = (key: WeekdayKey, patch: Partial<DaySchedule>) => {
    const current = value[key] ?? openDay();
    onChange({
      workingHours: { ...value, [key]: { ...current, ...patch } },
      timezone,
    });
  };

  const hasOpenDay = DAYS.some(({ key }) => !(value[key] ?? openDay()).closed);

  return (
    <div className="min-w-0 space-y-3" data-testid="working-hours-editor">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-theme">Timezone</p>
          <details className="relative shrink-0">
            <summary aria-label="About working hours" className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-500">
              <span aria-hidden="true">ℹ️</span>
            </summary>
            <div className="absolute right-0 z-20 mt-1 w-64 max-w-[calc(100vw-2.5rem)] rounded-xl bg-[color:var(--surface-primary)] p-3 text-xs text-theme shadow-lg">
              Fulfilment timers only count during your open hours in this timezone.
            </div>
          </details>
        </div>
        <UniversalSelect
          value={timezone}
          onChange={(tz) => onChange({ workingHours: value, timezone: tz })}
          options={tzOptions}
          searchable
          compact
          disabled={disabled}
          placeholder="Select your timezone"
        />
      </div>

      <section aria-label="Weekly working hours" className="min-w-0 rounded-xl bg-white/70 px-2.5 dark:bg-white/[0.03] sm:px-4">
        {DAYS.map(({ key, label }, index) => {
          const day = value[key] ?? openDay();
          const invalid = !day.closed && (!day.open || !day.close || day.close <= day.open);
          const editing = editingDay === key && !day.closed;
          const panelId = daySwitchId + '-times-' + key;
          return (
            <div key={key} className={`min-w-0 py-1.5 ${index > 0 ? 'border-t border-black/5 dark:border-white/10' : ''}`}>
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_3rem] items-center gap-1.5 sm:gap-4">
                <span className="min-w-0 break-words text-sm font-semibold leading-tight text-theme">{label}</span>
                {day.closed ? (
                  <span className="px-1 text-xs font-medium text-theme-secondary">Closed</span>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Edit ${label} hours, ${day.open || 'unset'} to ${day.close || 'unset'}`}
                    aria-expanded={editing}
                    aria-controls={editing ? panelId : undefined}
                    onClick={() => setEditingDay(editing ? null : key)}
                    className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-1 text-xs font-bold transition sm:px-2 sm:text-sm ${invalid ? 'text-rose-600 dark:text-rose-400' : 'text-purple-700 hover:bg-purple-500/10 dark:text-purple-300'} disabled:opacity-60`}
                  >
                    <span>{day.open || '—'}–{day.close || '—'}</span>
                    <span aria-hidden="true">✏️</span>
                  </button>
                )}
                <span id={daySwitchId + '-' + key} className="sr-only">{label} open</span>
                <Switch checked={!day.closed} disabled={disabled} onChange={(next) => {
                  if (!next && editingDay === key) setEditingDay(null);
                  setDay(key, { closed: !next });
                }} labelledBy={daySwitchId + '-' + key} className="min-h-11 justify-center" />
              </div>
              {editing ? (
                <div id={panelId} className="grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.05]">
                  <label className="min-w-0 text-xs font-semibold text-theme-secondary">
                    Opens
                    <input
                      aria-label={`${label} opening time`}
                      type="time"
                      value={day.open}
                      disabled={disabled}
                      onChange={(e) => setDay(key, { open: e.target.value })}
                      className="mt-1 block min-h-11 w-full min-w-0 rounded-lg bg-white px-1.5 text-sm font-bold text-theme dark:bg-white/5 sm:px-2"
                    />
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-theme-secondary">
                    Closes
                    <input
                      aria-label={`${label} closing time`}
                      type="time"
                      value={day.close}
                      disabled={disabled}
                      onChange={(e) => setDay(key, { close: e.target.value })}
                      className="mt-1 block min-h-11 w-full min-w-0 rounded-lg bg-white px-1.5 text-sm font-bold text-theme dark:bg-white/5 sm:px-2"
                    />
                  </label>
                  <button type="button" onClick={() => setEditingDay(null)} className="col-span-2 justify-self-end rounded-lg px-3 py-2 text-xs font-bold text-purple-700 dark:text-purple-300" disabled={disabled}>Done</button>
                </div>
              ) : null}
              {invalid ? (
                <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">{label}: close must be after open.</p>
              ) : null}
            </div>
          );
        })}
      </section>
      {!hasOpenDay ? <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">Keep at least one day open.</p> : null}
    </div>
  );
};

export default WorkingHoursEditor;
