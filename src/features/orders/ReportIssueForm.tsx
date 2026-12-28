import { useId, useRef, useState } from 'react';
import type { CustomOrderIssueType } from '@/api/CustomOrderApi';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { formatDayTime } from '@/lib/dayTime';
import { ISSUE_TYPES, MAX_ISSUE_PHOTOS, type IssueReport } from './reportIssue';

const MIN_WORDS = 10;
const SUPPORT_EMAIL = 'support@weaz.me';

/** Nothing will be delivered on these, so the 72 hours never start. */
const STOPPED = new Set(['REFUND_IN_PROGRESS', 'REJECTED_BY_BRAND', 'CANCELLED_BY_BUYER_PRE_ACCEPTANCE']);

export function ReportIssueForm({ status, windowEndsAt, busy, onReport, now = Date.now() }: {
  status: string;
  windowEndsAt?: string | null;
  busy: boolean;
  /** Resolves to true once the report is in. */
  onReport: (report: IssueReport) => Promise<boolean>;
  now?: number;
}) {
  const [issueType, setIssueType] = useState<CustomOrderIssueType | ''>('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const id = useId();
  const endsAt = windowEndsAt && Number.isFinite(Date.parse(windowEndsAt)) ? windowEndsAt : null;
  const delivered = status === 'DELIVERED_PENDING_BUYER_CONFIRMATION';

  if (!endsAt && STOPPED.has(status)) {
    return <p className="py-3 text-sm text-gray-600 dark:text-gray-300">
      This order has stopped and won’t be delivered. If you have a question about your refund, write
      to <a className="text-link underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
    </p>;
  }

  if (!delivered || !endsAt || Date.parse(endsAt) < now) {
    return <p className="py-3 text-sm text-gray-600 dark:text-gray-300">
      {endsAt && Date.parse(endsAt) < now
        ? `The 72 hours to report a problem ended on ${formatDayTime(endsAt)}.`
        : endsAt
          ? 'This order takes no new report. Message the maker if something is wrong.'
          : 'You can report a problem for 72 hours after this order is delivered.'}
    </p>;
  }

  const missing = !issueType ? 'Choose what is wrong.'
    : description.trim().length < MIN_WORDS ? 'Say what is wrong in a few words.'
      : photos.length === 0 ? 'Add at least one photo that shows it.' : null;

  return <details className="min-w-0 border-t border-theme">
    <summary className="cursor-pointer py-3 text-sm font-semibold">Report a problem</summary>
    <form className="space-y-3 pb-3" onSubmit={async (event) => {
      event.preventDefault();
      if (busy || missing || !issueType) return;
      if (await onReport({ issueType, description: description.trim(), photos })) {
        setDescription('');
        setPhotos([]);
      }
    }}>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        You can report until {formatDayTime(endsAt)}. ARU then reviews it with you and the maker.
      </p>
      <UniversalSelect label="What is wrong?" value={issueType} placeholder="Choose one"
        onChange={(value) => setIssueType(value as CustomOrderIssueType)} options={[...ISSUE_TYPES]} />
      <label className="block text-sm font-medium" htmlFor={`${id}-text`}>Tell us more</label>
      <textarea id={`${id}-text`} value={description} rows={4} maxLength={2000}
        onChange={(event) => setDescription(event.target.value)}
        className="w-full rounded-2xl bg-gray-100 px-3 py-2.5 text-sm dark:bg-white/5" />
      <div>
        <input ref={picker} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
          aria-label="Photos of the problem"
          onChange={(event) => {
            const chosen = Array.from(event.target.files ?? []);
            event.target.value = '';
            setPhotos((current) => [...current, ...chosen].slice(0, MAX_ISSUE_PHOTOS));
          }} />
        <button type="button" disabled={busy || photos.length >= MAX_ISSUE_PHOTOS} onClick={() => picker.current?.click()}
          className="min-h-11 rounded-full bg-gray-100 px-4 text-sm font-semibold disabled:opacity-60 dark:bg-white/10">
          Add photos
        </button>
        <span className="ml-3 text-xs text-gray-600 dark:text-gray-300">{photos.length} of {MAX_ISSUE_PHOTOS}</span>
        {photos.length > 0 && <ul className="mt-2 space-y-1 text-sm">
          {photos.map((photo, index) => <li key={`${photo.name}-${photo.lastModified}-${index}`} className="flex min-w-0 items-center justify-between gap-3">
            <span className="min-w-0 truncate">{photo.name}</span>
            <button type="button" disabled={busy} aria-label={`Remove ${photo.name}`} className="min-h-9 shrink-0 font-semibold"
              onClick={() => setPhotos((current) => current.filter((_, at) => at !== index))}>Remove</button>
          </li>)}
        </ul>}
        <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">The photos also go in your conversation with the maker, where ARU can see them.</p>
      </div>
      {missing && <p id={`${id}-missing`} className="text-sm text-gray-600 dark:text-gray-300">{missing}</p>}
      <button type="submit" disabled={busy || Boolean(missing)} aria-describedby={missing ? `${id}-missing` : undefined}
        className="min-h-11 rounded-full bg-rose-600 px-4 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? 'Sending…' : 'Send report'}
      </button>
    </form>
  </details>;
}
