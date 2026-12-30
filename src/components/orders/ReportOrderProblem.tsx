import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { Order } from '@/api/StoreApi';
import { IssuePhotos } from '@/features/orders/IssuePhotos';
import { IssueReportError, sendOrderProblem } from '@/features/orders/reportIssue';
import { formatDayTime } from '@/lib/dayTime';

const MIN_WORDS = 10;
const SENT = new Set(['SHIPPED', 'DELIVERED']);

/** Lets a shopper tell ARU about a problem from the order's own page, once it has been sent. */
export function ReportOrderProblem({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const id = useId();

  if (order.openProblemReportedAt || reported) {
    return (
      <section aria-label="Problem reported" className="rounded-2xl border border-theme px-4 py-4 text-sm">
        <p className="font-semibold text-gray-900 dark:text-white">ARU is looking into a problem on this order</p>
        <p className="mt-1 text-gray-600 dark:text-gray-300">
          {order.openProblemReportedAt ? `Reported on ${formatDayTime(order.openProblemReportedAt)}. ` : ''}
          Follow it in your conversation with the brand.
        </p>
      </section>
    );
  }

  if (!SENT.has(order.status) || order.paymentStatus !== 'PAID') return null;

  const missing = description.trim().length < MIN_WORDS ? 'Say what is wrong in a few words.' : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || missing) return;
    setBusy(true);
    try {
      const { photosShared } = await sendOrderProblem(order.id, { description: description.trim(), photos });
      setReported(true);
      if (photosShared) toast.success('Report sent. ARU will look into it.');
      else toast.error('Your report was sent, but your photos were not. Add them in your conversation with the brand.');
    } catch (error) {
      toast.error(error instanceof IssueReportError ? error.message : 'We couldn’t send your report. Please try again.');
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  return (
    <details className="min-w-0 rounded-2xl border border-theme px-4 text-sm">
      <summary className="cursor-pointer py-4 font-semibold text-gray-900 dark:text-white">Report a problem</summary>
      <form className="space-y-3 pb-4" onSubmit={(event) => void handleSubmit(event)}>
        <p className="text-gray-600 dark:text-gray-300">
          Tell ARU if something is wrong or missing, or the order didn’t arrive. ARU reviews it with you and the brand.
        </p>
        <label className="block font-medium" htmlFor={`${id}-text`}>What is wrong?</label>
        <textarea
          id={`${id}-text`}
          value={description}
          rows={4}
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
          className="w-full rounded-2xl bg-gray-100 px-3 py-2.5 dark:bg-white/5"
        />
        <IssuePhotos photos={photos} onChange={setPhotos} busy={busy} seller="the brand" />
        {missing ? <p id={`${id}-missing`} className="text-gray-600 dark:text-gray-300">{missing}</p> : null}
        <button
          type="submit"
          disabled={busy || Boolean(missing)}
          aria-describedby={missing ? `${id}-missing` : undefined}
          className="min-h-11 rounded-full bg-rose-600 px-4 font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Sending…' : 'Send report'}
        </button>
      </form>
    </details>
  );
}

export default ReportOrderProblem;
