import type { VerificationAttemptHistoryItem } from '@/types/verification';
import { verificationStatusLabel, verificationStatusTone } from './verificationShared';

interface VerificationHistoryPanelProps {
  attempts: VerificationAttemptHistoryItem[];
  defaultOpen?: boolean;
}

const formatStamp = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export default function VerificationHistoryPanel({
  attempts,
  defaultOpen = false,
}: VerificationHistoryPanelProps) {
  const count = attempts.length;

  return (
    <details
      className="group rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm"
      open={defaultOpen}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
        <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
          Attempt history
        </span>
        <span className="flex items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
          {count === 0 ? 'None yet' : `${count} attempt${count === 1 ? '' : 's'}`}
          <span aria-hidden="true" className="transition-transform duration-200 group-open:rotate-180">
            ▾
          </span>
        </span>
      </summary>

      <div className="border-t border-dashed border-outline-variant/40 px-4 pb-3 pt-2">
        {count === 0 ? (
          <p className="py-2 text-xs text-on-surface-variant">
            Your first submitted attempt will appear here.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-on-surface-variant/80">
                <th scope="col" className="py-1.5 pr-3 font-semibold">#</th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Submitted</th>
                <th scope="col" className="hidden py-1.5 pr-3 font-semibold sm:table-cell">Reviewed</th>
                <th scope="col" className="py-1.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dashed divide-outline-variant/40">
              {attempts.map((attempt) => (
                <tr key={attempt.id} className="align-top">
                  <td className="py-2 pr-3 font-bold tabular-nums text-on-surface">
                    {attempt.attemptNumber}
                  </td>
                  <td className="py-2 pr-3 tabular-nums text-on-surface">
                    {attempt.submittedAt ? formatStamp(attempt.submittedAt) : 'Not submitted'}
                    {attempt.rejectionReasons && attempt.rejectionReasons.length > 0 ? (
                      <ul className="mt-1 space-y-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                        {attempt.rejectionReasons.map((reason) => (
                          <li key={`${attempt.id}-${reason.code}-${reason.label}`}>• {reason.label}</li>
                        ))}
                      </ul>
                    ) : null}
                  </td>
                  <td className="hidden py-2 pr-3 tabular-nums text-on-surface-variant sm:table-cell">
                    {formatStamp(attempt.reviewedAt)}
                  </td>
                  <td className="py-2 text-right">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${verificationStatusTone(attempt.status)}`}
                    >
                      {verificationStatusLabel(attempt.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </details>
  );
}
