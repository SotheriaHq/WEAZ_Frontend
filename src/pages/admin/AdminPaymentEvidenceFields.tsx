import { formatDisplayDateTime } from '@/utils/dateDisplay';
import type { ReactNode } from 'react';

const fields: Record<string, string> = {
  customerFeePolicy: 'Customer fee policy', customerFeeAcceptedAt: 'Fee accepted at', customerFeeLegacyReconciled: 'Legacy fee reconciled',
  paymentMethod: 'Payment method', channel: 'Channel', saveCard: 'Card saving requested', expectedTotalMinor: 'Expected amount', expectedCurrency: 'Expected currency',
  gatewayInitializationStatus: 'Gateway initialization', gatewayInitializationQueuedAt: 'Initialization queued at',
  providerVerificationGateway: 'Verification gateway', providerVerificationStatus: 'Verification status', providerVerificationReference: 'Verified reference',
  providerVerificationTransactionId: 'Provider transaction ID', providerVerificationAmount: 'Provider observed amount', providerVerificationCurrency: 'Provider currency',
  providerVerificationChannel: 'Provider channel', providerVerificationPaidAt: 'Provider paid at', providerVerificationFeesMinor: 'Provider fee',
  providerVerificationRequestedMinor: 'Requested amount', providerVerificationObservedFeeMinor: 'Observed provider fee', providerVerificationVerifiedAt: 'Verified at',
  awaitingProviderConfirmation: 'Awaiting provider confirmation', recoveryAction: 'Recovery action', providerWebhookAmount: 'Webhook amount',
  providerWebhookCurrency: 'Webhook currency', providerWebhookFeesMinor: 'Webhook fee',
  type: 'Action type', status: 'Status', expiresAt: 'Expires at', bankName: 'Bank', currency: 'Currency', reference: 'Reference',
  rawStatus: 'Provider status', previousStatus: 'Previous status', nextStatus: 'Next status', amount: 'Amount', amountMinor: 'Amount',
  expectedMinor: 'Expected amount', providerTransactionId: 'Provider transaction ID', reason: 'Reason', reasonCode: 'Reason code', source: 'Source',
  outcome: 'Evidence result', orderNetMinor: 'Order amount before fee', grossMinor: 'Total charged', feeMinor: 'Processing fee',
  transactionId: 'Provider transaction ID', requiresManualResolution: 'Manual resolution required', reasons: 'Evidence reasons',
};
const groups: Record<string, string> = {
  customerFeeEstimate: 'Fee estimate at checkout', providerCustomerFeeBreakdown: 'Confirmed processing fee proof', providerEvidenceReview: 'Evidence under review',
};
function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function formatValue(key: string, value: unknown, currency: string): ReactNode {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (key.endsWith('Minor') || key === 'amount' || key.endsWith('Amount')) {
      const amount = key.endsWith('Minor') ? value / 100 : value;
      try { return new Intl.NumberFormat('en-NG', { style:'currency', currency }).format(amount); } catch { return String(amount); }
    }
    return String(value);
  }
  if (Array.isArray(value) && key === 'reasons') return value.filter(item => typeof item === 'string' && /^[A-Z0-9_]{1,80}$/.test(item)).join(', ').replaceAll('_', ' ');
  if (typeof value !== 'string' || value.length > 180 || /https?:\/\//i.test(value)) return null;
  if (key.endsWith('At') && Number.isFinite(Date.parse(value))) return formatDisplayDateTime(value);
  if (/^[A-Z_]+$/.test(value)) return value.replaceAll('_', ' ');
  return value;
}
export function AdminPaymentEvidenceFields({ value, currency }: { value: unknown; currency: string }) {
  const input = record(value);
  const rows = Object.entries(fields).flatMap(([key, label]) => {
    const formatted = formatValue(key, input[key], currency);
    return formatted === null || formatted === '' ? [] : [{ key, label, value: formatted }];
  });
  const nested = Object.entries(groups).filter(([key]) => Object.keys(record(input[key])).length);
  if (!rows.length && !nested.length) return <p className="text-xs text-slate-500 dark:text-slate-400">No recorded details.</p>;
  return <div className="space-y-3">
    {rows.length > 0 && <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-[minmax(125px,1fr)_2fr] text-sm">{rows.map(row => <div className="contents" key={row.key}>
      <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
      <dd className="break-words font-semibold text-slate-900 dark:text-white">{row.value}</dd>
    </div>)}</dl>}
    {nested.map(([key,label]) => <section key={key} className="rounded-xl bg-slate-100/70 p-3 dark:bg-white/[0.04]">
      <h4 className="mb-2 text-sm font-semibold">{label}</h4>
      <AdminPaymentEvidenceFields value={input[key]} currency={currency} />
    </section>)}
  </div>;
}
