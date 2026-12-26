import React, { useState } from 'react';
import { toast } from 'sonner';
import CustomOrderActionConfirmModal from '@/components/custom-orders/CustomOrderActionConfirmModal';
import { formatDateTime } from '@/components/custom-orders/CustomOrderUi';
import {
  customOrdersAdminApi,
  type CustomOrderDisputeFunds,
} from '@/api/CustomOrderApi';

export const DISPUTE_FUNDS_RELEASE_MIN_REASON = 10;

const formatMoney = (amount: number, currency = 'NGN') => {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
};

interface DisputeFrozenFundsPanelProps {
  orderId: string;
  disputeFunds?: CustomOrderDisputeFunds | null;
  canRelease: boolean;
  onReleased: () => void | Promise<void>;
}

/**
 * Shows released money frozen out of the brand's payout balance while a
 * dispute is open, and lets a permitted admin release it with a reason.
 */
const DisputeFrozenFundsPanel: React.FC<DisputeFrozenFundsPanelProps> = ({
  orderId,
  disputeFunds,
  canRelease,
  onReleased,
}) => {
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const frozen = Number(disputeFunds?.frozenForDispute ?? 0);
  const currency = disputeFunds?.currency || 'NGN';
  const activeRelease = disputeFunds?.activeRelease ?? null;
  if (!disputeFunds || (frozen <= 0 && !activeRelease)) return null;

  const trimmed = reason.trim();
  const reasonReady = trimmed.length >= DISPUTE_FUNDS_RELEASE_MIN_REASON;
  const showAction = canRelease && frozen > 0 && !activeRelease;
  const releasedBy =
    activeRelease?.releasedBy.username ||
    activeRelease?.releasedBy.email ||
    activeRelease?.releasedBy.id;

  const release = async () => {
    setBusy(true);
    try {
      await customOrdersAdminApi.releaseDisputeFrozenFunds(orderId, {
        reason: trimmed,
      });
      toast.success('Frozen funds released to the brand balance');
      setConfirmOpen(false);
      setReason('');
      await onReleased();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || 'Unable to release the frozen funds',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="space-y-3 rounded-2xl bg-black/[0.03] p-3 text-sm dark:bg-white/[0.04]"
      data-testid="dispute-frozen-funds"
    >
      {frozen > 0 ? (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">
            Frozen while dispute is open: {formatMoney(frozen, currency)}
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
            This released money is kept out of the brand&apos;s payout balance until the dispute is resolved.
          </p>
        </div>
      ) : null}

      {activeRelease ? (
        <div className="text-xs leading-5 text-slate-600 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-white">
            Released {formatMoney(activeRelease.amount, activeRelease.currency || currency)} to the brand balance
          </div>
          <div>
            By {releasedBy} on {formatDateTime(activeRelease.releasedAt)}
          </div>
          <div className="mt-1">Reason: {activeRelease.reason}</div>
        </div>
      ) : null}

      {showAction ? (
        <div className="space-y-2">
          <label
            htmlFor="dispute-funds-release-reason"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Reason for releasing the frozen funds
          </label>
          <textarea
            id="dispute-funds-release-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Why the brand should get this money before the dispute is resolved"
            className="w-full resize-none rounded-xl border-0 bg-white px-3 py-2 text-sm text-slate-900 outline-none ring-0 transition-transform duration-150 focus:scale-[1.01] focus:outline-none focus:ring-0 dark:bg-white/10 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {reasonReady
                ? 'Recorded against your account.'
                : `At least ${DISPUTE_FUNDS_RELEASE_MIN_REASON} characters.`}
            </span>
            <button
              type="button"
              disabled={!reasonReady || busy}
              onClick={() => setConfirmOpen(true)}
              className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-transform duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black"
            >
              Release frozen funds
            </button>
          </div>
        </div>
      ) : null}

      <CustomOrderActionConfirmModal
        open={confirmOpen}
        title="Release frozen funds?"
        description={`${formatMoney(frozen, currency)} becomes withdrawable for the brand while the dispute is still open. This is recorded against your account with your reason.`}
        confirmLabel="Release funds"
        busy={busy}
        onConfirm={() => void release()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
};

export default DisputeFrozenFundsPanel;
