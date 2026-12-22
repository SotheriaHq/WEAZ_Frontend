import { useEffect, useRef, useState } from 'react';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';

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
  providerFeeProven?: boolean;
  canRequestReleasedFeeReview?: boolean;
  recoveryAssessment?: { disposition: string; reasons: string[]; actionPerformed: false };
  checkoutStatus: string;
  checkoutExpiresAt: string;
  actionPerformed: false;
};

const dispositionLabels: Record<string, string> = {
  VERIFY_CAPTURE_EVIDENCE: 'Verify the capture evidence',
  EXISTING_OUTCOME_REVIEW: 'Review the existing payment or refund outcome',
  REFUND_OR_NEW_COMMITMENT_REVIEW: 'Review a refund or a new commitment with the shopper',
  CHECK_EXISTING_RECONCILIATION: 'Review the existing checkout for authorized reconciliation',
};

const reasonLabels: Record<string, string> = {
  AUTHENTICATED_FEE_PROOF_INCOMPLETE: 'Provider fee proof is incomplete or inconsistent.',
  ALREADY_FINALIZED_OR_REFUNDED: 'An order or refund already exists.',
  EXISTING_REFUND_OR_RECOVERY_RECORD: 'An existing refund or recovery record must be reviewed first.',
  PROVIDER_DISPUTE_OR_CHARGEBACK: 'A provider dispute or chargeback needs review.',
  ORIGINAL_HOLD_RELEASED: 'The original inventory hold was released.',
  ORIGINAL_COMMITMENT_NOT_ACTIVE: 'The original checkout is no longer active.',
  ORIGINAL_AMOUNT_NOT_MATCHED: 'The original checkout amount could not be matched.',
  ORIGINAL_LINES_NOT_UNCHANGED: 'The original items are missing or have changed.',
  CUSTOM_OR_MIXED_COMMITMENT_REQUIRES_REVIEW: 'Custom or mixed orders need a separate review.',
  EXACT_ORIGINAL_RESERVATION_MISSING: 'The original reservation no longer covers every item.',
};

const formatMinor = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2 }).format(value / 100)
    : 'Unavailable';

export default function ProviderFeeEvidencePreview({ reference }: { reference: string }) {
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [reason, setReason] = useState('');
  const [filing, setFiling] = useState(false);
  const [fileError, setFileError] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const filingRef = useRef(false);
  const evidenceSession = useRef<{ scope: number; identity: string | null } | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const read = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setEvidence(null);
    setError(false);
    setReason('');
    setReviewId(null);
    setFileError(false);
    const scope = getApiSessionScope();
    const identity = getApiSecurityIdentity();
    evidenceSession.current = { scope, identity };
    const config: SessionRequestConfig = { _authScope: scope, ...(identity ? { _securityIdentity: identity } : {}), signal: controller.signal };
    try {
      const response = await apiClient.get<Evidence>(
        `/admin/finance/payments/${encodeURIComponent(reference)}/provider-fee-evidence`,
        config,
      );
      const result = unwrapApiResponse<Evidence>(response.data);
      if (result?.reference !== reference || result.actionPerformed !== false || result.currency !== 'NGN' || !result.provider) {
        throw new Error('Invalid evidence response');
      }
      if (!controller.signal.aborted && getApiSessionScope() === scope && getApiSecurityIdentity() === identity) setEvidence(result);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const fileReview = async () => {
    const session = evidenceSession.current;
    const proof = evidence?.provider;
    if (filingRef.current || !reason.trim() || !evidence?.canRequestReleasedFeeReview ||
        evidence.providerFeeProven !== true || !proof?.transactionId || proof.amountMinor == null || proof.feesMinor == null ||
        !session || getApiSessionScope() !== session.scope || getApiSecurityIdentity() !== session.identity) return;
    filingRef.current = true;
    setFiling(true);
    setFileError(false);
    const config: SessionRequestConfig = {
      _authScope: session.scope, ...(session.identity ? { _securityIdentity: session.identity } : {}),
      signal: request.current?.signal,
    };
    try {
      const response = await apiClient.post(
        `/admin/finance/payments/${encodeURIComponent(reference)}/released-buyer-fee-review`,
        { expectedReference: reference, expectedTransactionId: proof.transactionId, expectedGrossMinor: proof.amountMinor, expectedFeeMinor: proof.feesMinor, reason: reason.trim() },
        config,
      );
      const result = unwrapApiResponse<{ reference?: string; reviewId?: string; paymentActionPerformed?: boolean }>(response.data);
      if (result.reference !== reference || !result.reviewId || result.paymentActionPerformed !== false) throw new Error('Review not confirmed');
      if (!config.signal?.aborted && getApiSessionScope() === session.scope && getApiSecurityIdentity() === session.identity) setReviewId(result.reviewId);
    } catch {
      if (!config.signal?.aborted) setFileError(true);
    } finally {
      filingRef.current = false;
      if (!config.signal?.aborted) setFiling(false);
    }
  };

  const assessment = evidence?.recoveryAssessment?.actionPerformed === false ? evidence.recoveryAssessment : null;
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
    ['Original checkout expiry', Number.isFinite(Date.parse(evidence.checkoutExpiresAt)) ? new Date(evidence.checkoutExpiresAt).toLocaleString() : 'Unavailable'],
    ['Evidence outcome', evidence.evidenceOutcome || 'Unavailable'],
    ['Evidence reasons', Array.isArray(evidence.evidenceReasons) ? evidence.evidenceReasons.join(', ') || 'None' : 'Unavailable'],
    ['Amount and fee arithmetic', evidence.amountAndFeeArithmeticMatches ? 'Matches the original amount' : 'Unverified or does not match'],
    ...(typeof evidence.providerFeeProven === 'boolean' ? [['Authenticated fee proof', evidence.providerFeeProven ? 'Verified for this capture' : 'Not verified'] as [string, string]] : []),
  ] : [];

  return (
    <section className="rounded-2xl bg-slate-50 px-4 py-4 dark:bg-white/[0.04]" aria-label="Read-only provider fee evidence">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Provider fee evidence (SIT only)</h3>
        <button type="button" onClick={() => void read()} disabled={loading || filing} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900">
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
      {assessment ? (
        <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-white/10" aria-label="Read-only recovery assessment">
          <h4 className="text-sm font-semibold">{dispositionLabels[assessment.disposition] ?? 'Keep the payment under review'}</h4>
          {Array.isArray(assessment.reasons) && assessment.reasons.length ? (
            <ul className="mt-2 space-y-1 text-sm">
              {Array.from(new Set(assessment.reasons)).map((reason) => <li key={reason}>{reasonLabels[reason] ?? 'An additional condition needs finance review.'}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      {evidence?.canRequestReleasedFeeReview && evidence.providerFeeProven ? (
        <form onSubmit={(event) => { event.preventDefault(); void fileReview(); }} className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3 dark:border-white/10" aria-label="File a Finance recovery review">
          {reviewId ? <p role="status">Finance review filed: {reviewId}. No funds moved and no order was created.</p> : (
            <>
              <p className="text-sm">File an internal Finance review for the exact capture above. This does not issue a refund or recreate the order.</p>
              <label className="block text-sm">Reason for Finance review
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500}
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-2 dark:border-slate-600" />
              </label>
              <button type="submit" disabled={filing || !reason.trim()} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {filing ? 'Filing review…' : 'File Finance review only'}
              </button>
              {fileError ? <p role="alert">The review could not be confirmed. No refund or order action was requested. Read the evidence again before trying.</p> : null}
            </>
          )}
        </form>
      ) : null}
    </section>
  );
}
