import { useEffect, useRef, useState } from 'react';
import { apiClient } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

type Evidence = {
  reference: string;
  existingStatus: string;
  currency: 'NGN';
  expectedMinor: number;
  provider: {
    status: string | null;
    transactionId: string | null;
    channel: string | null;
    amountMinor: number | null;
    requestedMinor: number | null;
    feesMinor: number | null;
  };
  evidenceOutcome: string;
  evidenceReasons: string[];
  amountAndFeeArithmeticMatches: boolean;
  checkoutStatus: string;
  checkoutExpiresAt: string;
  actionPerformed: false;
};

const formatMinor = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2 }).format(value / 100)
    : 'Unavailable';

export default function ProviderFeeEvidencePreview({ reference }: { reference: string }) {
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const read = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setEvidence(null);
    setError(false);
    try {
      const response = await apiClient.get<Evidence>(
        `/admin/finance/payments/${encodeURIComponent(reference)}/provider-fee-evidence`,
        { signal: controller.signal },
      );
      const result = unwrapApiResponse<Evidence>(response.data);
      if (result?.reference !== reference || result.actionPerformed !== false || result.currency !== 'NGN' || !result.provider) {
        throw new Error('Invalid evidence response');
      }
      if (!controller.signal.aborted) setEvidence(result);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const fields: Array<[string, string]> = evidence ? [
    ['Original order amount', formatMinor(evidence.expectedMinor)],
    ['Provider captured gross', formatMinor(evidence.provider.amountMinor)],
    ['Provider requested amount', formatMinor(evidence.provider.requestedMinor)],
    ['Provider processing fee', formatMinor(evidence.provider.feesMinor)],
    ['Provider status', evidence.provider.status || 'Unavailable'],
    ['Provider transaction ID', evidence.provider.transactionId || 'Unavailable'],
    ['Payment channel', evidence.provider.channel || 'Unavailable'],
    ['Existing attempt status', evidence.existingStatus || 'Unavailable'],
    ['Original checkout status', evidence.checkoutStatus || 'Unavailable'],
    ['Original checkout expiry', Number.isFinite(Date.parse(evidence.checkoutExpiresAt)) ? formatDisplayDateTime(evidence.checkoutExpiresAt) : 'Unavailable'],
    ['Evidence outcome', evidence.evidenceOutcome || 'Unavailable'],
    ['Evidence reasons', Array.isArray(evidence.evidenceReasons) ? evidence.evidenceReasons.join(', ') || 'None' : 'Unavailable'],
    ['Amount and fee arithmetic', evidence.amountAndFeeArithmeticMatches ? 'Matches the original amount' : 'Unverified or does not match'],
  ] : [];

  return (
    <section className="rounded-2xl bg-slate-50 px-4 py-4 dark:bg-white/[0.04]" aria-label="Read-only provider fee evidence">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Provider fee evidence (SIT only)</h3>
        <button type="button" onClick={() => void read()} disabled={loading} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">
          {loading ? 'Reading evidence…' : 'Read provider fee evidence'}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Read-only. This does not reconcile, capture, fulfil or refund any payment. Keep the attempt under finance review. Do not pay again.</p>
      {error ? <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">Provider fee evidence is unavailable. No payment action was performed. Retry when available.</p> : null}
      {evidence ? (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2" aria-live="polite">
          {fields.map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}
        </dl>
      ) : null}
    </section>
  );
}
