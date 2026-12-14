import React from 'react';
import Input from '@/components/ui/Input';
import type { VisitSlotDraft, VisitSlotErrors } from './visitWindowForm';
import { localDateValue } from './visitWindowForm';

interface VisitSlotFieldsProps {
  drafts: VisitSlotDraft[];
  errors: VisitSlotErrors[];
  showErrors: boolean;
  withEnd: boolean;
  minRows: number;
  maxRows: number;
  disabled?: boolean;
  optionNoun: string;
  timeZoneLabel: string;
  onChange: (next: VisitSlotDraft[]) => void;
  onAdd: () => void;
}

const VisitSlotFields: React.FC<VisitSlotFieldsProps> = ({
  drafts,
  errors,
  showErrors,
  withEnd,
  minRows,
  maxRows,
  disabled,
  optionNoun,
  timeZoneLabel,
  onChange,
  onAdd,
}) => {
  const today = localDateValue(new Date());
  const update = (key: string, field: 'date' | 'start' | 'end', value: string) =>
    onChange(
      drafts.map((draft) => (draft.key === key ? { ...draft, [field]: value } : draft)),
    );
  const remove = (key: string) =>
    onChange(drafts.filter((draft) => draft.key !== key));
  const canRemove = drafts.length > minRows;
  const timeHint = timeZoneLabel ? `Your time (${timeZoneLabel})` : 'Your local time';

  return (
    <div className="space-y-3">
      {drafts.map((draft, index) => {
        const rowErrors = errors[index] ?? {};
        const touched = Boolean(draft.date || draft.start || draft.end);
        const show = showErrors || touched;
        const position = `${optionNoun} ${index + 1}`;
        return (
          <fieldset
            key={draft.key}
            className="rounded-xl border border-black/[0.06] p-3 dark:border-white/10"
          >
            <legend className="sr-only">{position}</legend>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span
                aria-hidden="true"
                className="text-sm font-semibold text-slate-900 dark:text-white"
              >
                {position}
              </span>
              {canRemove ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => remove(draft.key)}
                  aria-label={`Remove ${position.toLowerCase()}`}
                  className="h-8 rounded-lg px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-60 dark:text-rose-300"
                >
                  Remove time
                </button>
              ) : null}
            </div>
            <div
              className={`grid gap-x-3 ${withEnd ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}
            >
              <Input
                type="date"
                label="Date"
                required
                inputSize="sm"
                min={today}
                value={draft.date}
                disabled={disabled}
                aria-label={`${position} date`}
                aria-invalid={Boolean(show && rowErrors.date)}
                error={show ? rowErrors.date : undefined}
                onChange={(event) => update(draft.key, 'date', event.target.value)}
              />
              <Input
                type="time"
                label={withEnd ? 'Start time' : 'Time'}
                required
                inputSize="sm"
                value={draft.start}
                disabled={disabled}
                aria-label={`${position} ${withEnd ? 'start time' : 'time'}`}
                aria-invalid={Boolean(show && rowErrors.start)}
                error={show ? rowErrors.start : undefined}
                helperText={withEnd ? undefined : timeHint}
                onChange={(event) => update(draft.key, 'start', event.target.value)}
              />
              {withEnd ? (
                <Input
                  type="time"
                  label="End time"
                  required
                  inputSize="sm"
                  value={draft.end}
                  disabled={disabled}
                  aria-label={`${position} end time`}
                  aria-invalid={Boolean(show && rowErrors.end)}
                  error={show ? rowErrors.end : undefined}
                  helperText={timeHint}
                  onChange={(event) => update(draft.key, 'end', event.target.value)}
                />
              ) : null}
            </div>
          </fieldset>
        );
      })}
      <button
        type="button"
        disabled={disabled || drafts.length >= maxRows}
        onClick={onAdd}
        className="inline-flex h-9 items-center justify-center rounded-lg bg-black/[0.05] px-3 text-sm font-semibold text-slate-700 transition hover:bg-black/[0.08] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/10 dark:text-slate-200"
      >
        {drafts.length >= maxRows ? `Up to ${maxRows} times` : 'Add time'}
      </button>
    </div>
  );
};

export default VisitSlotFields;
