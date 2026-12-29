import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PayoutRequestFlow from '@/components/payouts/PayoutRequestFlow';
import { getStoreWallet, type StoreWalletResponse } from '@/api/StoreApi';
import { getPayoutStatusMeta } from '@/components/payouts/payoutStatus';
import { PAYOUT_MINIMUM_NGN, payoutDestinationReadiness } from '@/lib/payoutReadiness';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { releasedFundsIconDef } from '@/components/icons/definitions/released-funds';
import { heldFundsIconDef } from '@/components/icons/definitions/held-funds';
import { analyticsIconDef } from '@/components/icons/definitions/analytics';
import { bankPayoutIconDef } from '@/components/icons/definitions/bank-payout';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const formatMoney = (amount: number, currency: string) => {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: currency || 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return formatDisplayDateTime(parsed);
};

const cardClassName =
  'rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-black/20';

const BrandWalletPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wallet, setWallet] = useState<StoreWalletResponse | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await getStoreWallet();
      setWallet(payload);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load wallet data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const availableForPayout = Number(wallet?.summary.availableForPayout || 0);
  const readiness = payoutDestinationReadiness(wallet?.paymentAccount ?? null);
  const canRequestPayout =
    !loading && !!wallet?.brandId && availableForPayout >= PAYOUT_MINIMUM_NGN;

  const payoutUnavailableReason = !wallet?.brandId
    ? 'Brand wallet is not ready yet.'
    : availableForPayout < PAYOUT_MINIMUM_NGN
      ? 'Minimum payout amount is NGN 5,000.'
      : !readiness.ready
        ? readiness.message
        : null;

  const metrics = useMemo(() => {
    const currency = wallet?.currency || 'NGN';
    const summary = wallet?.summary;
    return [
      {
        label: 'Available for payout',
        iconDef: releasedFundsIconDef,
        value: formatMoney(summary?.availableForPayout || 0, currency),
      },
      {
        label: 'Held in escrow',
        iconDef: heldFundsIconDef,
        value: formatMoney(summary?.heldInEscrow || 0, currency),
      },
      {
        label: 'Total earnings',
        iconDef: analyticsIconDef,
        value: formatMoney(summary?.totalEarnings || 0, currency),
      },
      {
        label: 'Total paid out',
        iconDef: bankPayoutIconDef,
        value: formatMoney(summary?.totalPaidOut || 0, currency),
      },
    ];
  }, [wallet]);

  return (
    <section className="space-y-4" data-settings-section>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SettingsSectionHeading className="text-lg font-semibold text-gray-900 dark:text-white">Brand wallet</SettingsSectionHeading>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Track available balance, escrow holds, and recent payout outcomes.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadWallet()}
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
              disabled={loading}
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setFlowOpen(true)}
              disabled={!canRequestPayout}
              className="rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60 wiez-lg-surface wiez-lg-interactive wiez-lg-regular wiez-lg-borderless wiez-lg-tone-brand"
            >
              Request payout
            </button>
            <Link
              to="/store/payouts"
              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary/90"
            >
              View payout history
            </Link>
          </div>
          {payoutUnavailableReason ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">{payoutUnavailableReason}</p>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className={cardClassName}>
            <div className="flex items-center justify-between gap-2 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <span>{metric.label}</span>
              <AruIconGlyph def={metric.iconDef} size={16} />
            </div>
            <div className={`mt-1 text-lg [overflow-wrap:anywhere] ${loading ? 'font-semibold text-gray-900 dark:text-white' : 'aru-price-current font-bold'}`}>{loading ? '…' : metric.value}</div>
          </div>
        ))}
      </div>

      <div data-settings-section className={cardClassName}>
        <div className="flex items-center justify-between gap-2">
          <SettingsSectionHeading as="h3" className="text-sm font-semibold text-gray-900 dark:text-white">Recent payouts</SettingsSectionHeading>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Pending: {wallet?.summary.pendingPayoutCount ?? 0}
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {!loading && (!wallet?.recentPayouts || wallet.recentPayouts.length === 0) ? (
            <div className="rounded-lg border border-dashed border-gray-200 px-3 py-3 text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
              No payouts yet.
            </div>
          ) : null}

          {(wallet?.recentPayouts || []).map((row) => {
            const status = getPayoutStatusMeta(row.status);
            return (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2 dark:border-white/10"
              >
                <div>
                  <div className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatMoney(row.amount, row.currency)}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    Created: {formatDate(row.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to={`/store/payouts/${row.id}`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    View details
                  </Link>
                  <div className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${status.tone}`}>
                    {status.emoji} {status.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <PayoutRequestFlow
        open={flowOpen}
        brandId={wallet?.brandId ?? ''}
        onClose={() => setFlowOpen(false)}
        onSubmitted={() => void loadWallet()}
      />
    </section>
  );
};

export default BrandWalletPanel;
