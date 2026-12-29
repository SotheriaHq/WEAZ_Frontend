import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import { LEGAL_PAGE_VERSION } from '@/pages/legal/legalVersion';
import { getFriendlyErrorMessage } from '@/utils/errorMessage';
import { subscriptionQuoteRemainingMs } from '@/api/subscriptionQuote';
import { SecurityVerificationCancelled } from '@/auth/securityChallenge';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getStoreStatus } from '@/api/StoreApi';
import { brandApi } from '@/api/BrandApi';
import {
  brandSubscriptionApi,
  type SubscriptionPreview,
  type SubscriptionCheckout,
} from '@/api/BrandSubscriptionApi';
import {
  isBrandOwner,
  getActiveBrandId,
  hasActiveBrandMembership,
} from '@/lib/brandAccess';
import type { RootState } from '@/store';
import { switchStudioWorkspace } from '@/auth/studioWorkspaceSwitch';
import {
  QueueBrandCounts,
  queueTierName,
} from '@/components/custom-orders/CustomOrderQueue';
import { useQueueConfirm } from '@/components/custom-orders/useQueueConfirm';
import { openPaystackInline } from '@/lib/paystackInline';
import {
  UNAPPROVED_PAYMENT_DESTINATION_MESSAGE,
  approvedHostedPaymentUrl,
  resolvePaymentLaunchPlan,
} from '@/lib/inAppPaymentSession';
import { SubscriptionPaymentBreakdown } from '@/components/custom-orders/SubscriptionPaymentBreakdown';
import { SubscriptionHistory } from '@/components/custom-orders/SubscriptionHistory';
import { BrandQueueSettings } from '@/components/custom-orders/QueueBrandControls';
import { SubscriptionPaymentMethods } from '@/components/custom-orders/SubscriptionPaymentMethods';
import Button from '@/components/ui/Button';
import { planNotice } from '@/lib/subscriptionPlanNotice';
import { PlanNoticeBanner } from '@/components/custom-orders/PlanNoticeBanner';
import { showNotice } from '@/components/ui/NoticeModal';
import { SubscriptionTierBadge } from '@/components/brand/SubscriptionTierBadge';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const money =(amount: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(
    amount,
  );

const date = (value?: string | null) =>
  value
    ? formatDisplayDateTime(value, { timeZone: 'Africa/Lagos' }) + ' WAT'
    : 'Not scheduled';

export default function SubscriptionBillingSettings() {
  const profile = useSelector((state: RootState) => state.user.profile);
  const [params] = useSearchParams();
  const client = useQueryClient();
  const [workspaceUnavailable, setWorkspaceUnavailable] = useState<string | null>(null);
  const requestedBrandId = params.get('brandId');
  const activeBrandId = getActiveBrandId(profile);
  const switching = Boolean(
    requestedBrandId &&
      requestedBrandId !== activeBrandId &&
      isBrandOwner(profile, requestedBrandId),
  );

  useEffect(() => {
    if (!switching || !requestedBrandId || workspaceUnavailable === requestedBrandId) return;
    let cancelled = false;
    void switchStudioWorkspace(profile, requestedBrandId, client).then(result => {
      if (!cancelled && result === 'unavailable') setWorkspaceUnavailable(requestedBrandId);
    });
    return () => { cancelled = true; };
  }, [client, profile, switching, requestedBrandId, workspaceUnavailable]);

  if (requestedBrandId && requestedBrandId !== activeBrandId)
    return (
      <div className="rounded-2xl p-6 text-center text-slate-600 dark:text-slate-300">
        <p role="status">
          {switching
            ? workspaceUnavailable === requestedBrandId ? 'The server could not confirm this billing workspace. Your current store is unchanged.' : 'Opening your billing workspace…'
            : 'Only the brand owner can open this billing workspace.'}
        </p>
      </div>
    );

  if (!hasActiveBrandMembership(profile)) {
    return <BrandSubscriptionContent isGuestView={true} />;
  }

  return (
    <BrandSubscriptionContent
      key={`${profile?.id || ''}:${getActiveBrandId(profile) || ''}`}
    />
  );
}

function BrandSubscriptionContent({ isGuestView: _isGuestView = false }: { isGuestView?: boolean } = {}) {
  const profile = useSelector((state: RootState) => state.user.profile);
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const store = useQuery({
    queryKey: ['subscription-store', profile?.activeBrandId ?? profile?.id],
    queryFn: () => getStoreStatus(),
  });
  const brandId = store.data?.brandId;
  const canManage = Boolean(brandId && isBrandOwner(profile, brandId));
  const storeLocked = store.data?.isSetupComplete === false;
  const backToStudio = !storeLocked && params.get('from') === 'studio';

  const verification = useQuery({
    queryKey: ['brand-verification-status', brandId],
    queryFn: () => brandApi.getVerificationStatus(brandId!),
    enabled: Boolean(brandId),
  });

  const isBrandVerified =
    verification.data?.verificationStatus === 'APPROVED' ||
    Boolean((profile as any)?.isBrandVerified);

  const billing = useQuery({
    queryKey: ['brand-queue-subscription', brandId, profile?.id],
    queryFn: () => brandSubscriptionApi.get(brandId!),
    enabled: canManage,
  });

  const client = useQueryClient();
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ['brand-commerce-access'] });
  }, [
    client,
    billing.data?.subscription?.tierKey,
    billing.data?.subscription?.status,
    billing.data?.subscription?.currentPeriodEnd,
  ]);

  const refetchBilling = billing.refetch;
  const [consent, setConsent] = useState(false);
  const [selectedCard, setSelectedCard] = useState('');
  const [section, setSection] = useState<
    'plans' | 'history' | 'cards' | 'preferences'
  >('plans');
  const [selectedTier, setSelectedTier] = useState('');
  const [preview, setPreview] = useState<SubscriptionPreview | null>(null);
  const [quoteExpired, setQuoteExpired] = useState(false);
  const previewEpoch = useRef(0);
  const previewPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The review panel sits below the tier comparison, so bring it into view once the price arrives.
    const panel = previewPanel.current;
    if (!preview || !panel) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    panel.focus({ preventScroll: true });
  }, [preview]);
  useEffect(() => {
    setQuoteExpired(false);
    if (!preview) return;
    const expire = () => { setQuoteExpired(true); setConsent(false); };
    const remaining = subscriptionQuoteRemainingMs(preview);
    if (remaining <= 0) { expire(); return; }
    const timer = setTimeout(expire, remaining);
    return () => clearTimeout(timer);
  }, [preview]);
  const [pending, setPending] = useState<SubscriptionCheckout | null>(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const [verificationMessage, setVerificationMessage] = useState('');
  const verificationRef = useRef<string | null>(null);
  const { confirm, ConfirmDialog } = useQueueConfirm();

  const callbackReference =
    params.get('subscriptionReference') ||
    params.get('reference') ||
    params.get('trxref');

  const verify = useCallback(
    async (reference: string) => {
      if (!brandId) return;
      setBusy(true);
      try {
        const result = await brandSubscriptionApi.verify(brandId, reference);
        setVerificationMessage(
          ['PAID', 'SUCCESS', 'ACTIVE'].includes(result.status?.toUpperCase())
            ? 'Payment verified. Your subscription has been refreshed from ARU.'
            : `Payment status: ${result.status}. Your existing entitlement is preserved until the payment is confirmed.`,
        );
        await refetchBilling();
      } catch (error: unknown) {
        setVerificationMessage(
          getFriendlyErrorMessage(
            error,
            'Payment could not be verified yet. Retry verification; do not start another payment.',
          ),
        );
      } finally {
        setBusy(false);
      }
    },
    [brandId, refetchBilling],
  );

  useEffect(() => {
    if (
      !brandId ||
      !callbackReference ||
      verificationRef.current === callbackReference
    )
      return;
    verificationRef.current = callbackReference;
    setPending({
      reference: callbackReference,
      amountNgn: 0,
      effectiveAt: '',
      action: 'VERIFYING',
    });
    void verify(callbackReference);
  }, [brandId, callbackReference, verify]);

  async function loadPreview(tierKey: string) {
    if (!brandId) return;
    const epoch = ++previewEpoch.current;
    setSelectedTier(tierKey);
    setPreview(null);
    setConsent(false);
    setBusy(true);
    try {
      const quote = await brandSubscriptionApi.preview(brandId, tierKey);
      if (mounted.current && epoch === previewEpoch.current) setPreview(quote);
    } catch (error: unknown) {
      if (!mounted.current || epoch !== previewEpoch.current) return;
      if (error instanceof SecurityVerificationCancelled) {
        // Closing the verification is a choice, not a failure; expiry or a session change still says why.
        setSelectedTier('');
        if (error.message !== new SecurityVerificationCancelled().message) toast.error(error.message);
        return;
      }
      toast.error(
        getFriendlyErrorMessage(error, 'Unable to preview the subscription change.'),
      );
    } finally {
      if (mounted.current && epoch === previewEpoch.current) setBusy(false);
    }
  }

  async function launch(result: SubscriptionCheckout) {
    if (!mounted.current) return;
    const plan = resolvePaymentLaunchPlan({
      status: result.status,
      providerAccessCode: result.providerAccessCode,
      authorizationUrl: result.authorizationUrl,
    });
    if (plan.kind === 'INLINE') {
      await openPaystackInline(plan.accessCode, {
        onSuccess: () => {
          if (result.reference) void verify(result.reference);
        },
        onCancel: () =>
          setVerificationMessage(
            'Payment window closed. Check the payment status before trying a new checkout.',
          ),
      });
    } else if (plan.kind === 'REDIRECT') {
      window.location.assign(plan.url);
    } else if (plan.kind === 'FAILED') throw new Error(plan.message);
    else if (result.reference) await verify(result.reference);
  }

  async function checkout() {
    if (!brandId || !preview || !consent || !canManage || quoteExpired) return;
    if (
      !(await confirm({
        title: 'Confirm subscription change',
        message: `${money(preview.amountNgn)} ${preview.kind === 'DOWNGRADE' ? 'due at renewal' : 'due now'}. Effective ${date(preview.effectiveAt)}. ${preview.kind.includes('DOWNGRADE') ? 'The current paid period is not refunded.' : 'The billing anniversary is preserved for an upgrade.'} Recurring monthly charges use the accepted subscription price.`,
        confirmText:
          preview.amountNgn > 0
            ? 'Continue to secure payment'
            : 'Confirm change',
      }))
    )
      return;
    if (!mounted.current) return;
    setBusy(true);
    try {
      const callback = new URL('/settings', window.location.origin);
      callback.searchParams.set('tab', 'subscription-billing');
      callback.searchParams.set('brandId', brandId);
      const embedded = params.get('surface');
      if (embedded) callback.searchParams.set('surface', embedded);
      const result = await brandSubscriptionApi.checkout(
        brandId,
        selectedTier,
        callback.toString(),
        preview,
        selectedCard || undefined,
      );
      if (!mounted.current) return;
      setPreview(null);
      setConsent(false);
      setPending(result);
      if (
        result.action === 'SCHEDULED_DOWNGRADE' ||
        result.action === 'UNCHANGED'
      ) {
        await billing.refetch();
        toast.success(
          result.action === 'SCHEDULED_DOWNGRADE'
            ? 'Downgrade scheduled for renewal.'
            : 'This tier is already current.',
        );
      } else await launch(result);
    } catch (error: unknown) {
      // ARU's reason for refusing a plan payment can be long, and a toast
      // leaves after a few seconds. Show it in a notice that stays until closed.
      showNotice({
        title: 'Payment not started',
        tone: 'blocked',
        message: getFriendlyErrorMessage(
          error,
          'Unable to initialize subscription checkout.',
        ),
        dismissLabel: 'OK',
      });
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (
      !brandId ||
      !(await confirm({
        title: 'Stop automatic renewal?',
        message:
          `Your plan stays in place until ${date(billing.data?.subscription?.currentPeriodEnd)}. Then your brand moves to the free plan: 1 active custom order at a time. Orders already active continue to completion, and waiting orders keep their place. You can subscribe again once it ends. The current paid period is not refunded.`,
        confirmText: 'Stop renewal',
        isDestructive: true,
      }))
    )
      return;
    setBusy(true);
    try {
      await brandSubscriptionApi.cancelRenewal(brandId);
      await billing.refetch();
      toast.success('Automatic renewal cancelled.');
    } catch (error: unknown) {
      toast.error(getFriendlyErrorMessage(error, 'Unable to cancel renewal.'));
    } finally {
      setBusy(false);
    }
  }

  const subscription = billing.data?.subscription;

  if (store.isSuccess && !canManage)
    return (
      <div className="rounded-2xl p-6 text-center text-slate-600 dark:text-slate-300">
        <p role="status">
          Only the brand owner can access billing, subscription history, and saved payment methods.
        </p>
      </div>
    );

  const tiers = billing.data?.tiers ?? [];
  const notice = planNotice(
    subscription,
    tiers,
    (key) => queueTierName(key ?? ''),
    billing.data?.serverNow ? Date.parse(billing.data.serverNow) : undefined,
  );

  function showPlans() {
    setSection('plans');
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      document
        .getElementById('billing-tiers')
        ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  }

  return (
    <div className="space-y-6 pb-12 text-slate-900 dark:text-white">
      {ConfirmDialog}

      {/* Navigation and Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to={backToStudio ? '/studio?tab=store' : '/settings'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400 mb-1"
          >
            <span aria-hidden="true">←</span> {backToStudio ? 'Back to Studio' : 'Back to Settings'}
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            Billing & Subscriptions
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Manage your custom order capacity, intake priority, and renewal schedule.
          </p>
        </div>
        {storeLocked ? null : (
          <div className="flex items-center gap-2">
            <Link
              className="inline-flex items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-3.5 py-2 text-xs font-semibold transition hover:bg-purple-100 dark:hover:bg-purple-900/50 shadow-sm"
              to="/studio?tab=orders&orderTab=custom"
            >
              Custom Orders Queue →
            </Link>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <nav
        aria-label="Billing sections"
        className="flex space-x-1 rounded-2xl bg-slate-100/80 p-1 dark:bg-slate-900/60 shadow-inner"
      >
        {(['plans', 'history', 'cards', 'preferences'] as const).map(
          (value) => (
            <button
              key={value}
              type="button"
              aria-pressed={section === value}
              className={`flex-1 rounded-xl py-2.5 text-xs sm:text-sm font-semibold transition-all ${
                section === value
                  ? 'bg-white text-purple-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
              }`}
              onClick={() => setSection(value)}
            >
              {
                {
                  plans: 'Plans & Capacity',
                  history: 'Billing History',
                  cards: 'Payment Methods',
                  preferences: 'Queue Preferences',
                }[value]
              }
            </button>
          ),
        )}
      </nav>

      {/* Preferences Section */}
      {section === 'preferences' && brandId ? (
        <div className="space-y-6">
          <QueueBrandCounts brandId={brandId} />
          <BrandQueueSettings brandId={brandId} />
        </div>
      ) : null}

      {/* Loading & Error States */}
      {(store.isPending || billing.isPending) && (
        <div className="wiez-card-base rounded-2xl p-8 text-center text-gray-500">
          <p role="status">Loading subscription details…</p>
        </div>
      )}

      {(store.isError || billing.isError) && (
        <div className="wiez-card-base rounded-2xl p-6 text-center text-red-600 dark:text-red-400">
          <p role="alert" className="mb-3">
            Unable to load subscription information.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void store.refetch();
              void billing.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Plan ending, lapsed or shrinking: on every section, never a surprise. */}
      {notice ? (
        <PlanNoticeBanner notice={notice}>
          <Button variant="primary" size="sm" onClick={showPlans}>
            See plans
          </Button>
          {subscription?.status === 'PAST_DUE' ? (
            <Button variant="secondary" size="sm" onClick={() => setSection('cards')}>
              Payment methods
            </Button>
          ) : null}
        </PlanNoticeBanner>
      ) : null}

      {/* Plans Section */}
      {section === 'plans' ? (
        <div className="space-y-6">
{/* Top banner replaced with inline minimal notice */}

          {/* Current Subscription Overview (ITEM 24) */}
          {subscription ? (
            <div data-settings-section className="space-y-5 py-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                      Current Subscription
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        subscription.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : subscription.status === 'PAST_DUE'
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-500/20 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          subscription.status === 'ACTIVE'
                            ? 'bg-emerald-500'
                            : subscription.status === 'PAST_DUE'
                              ? 'bg-amber-500'
                              : 'bg-slate-500'
                        }`}
                      />
                      {subscription.status}
                    </span>
                  </div>
                  <SettingsSectionHeading className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2.5">
                    <SubscriptionTierBadge
                      tierKey={subscription.tierKey}
                      variant="icon"
                      size={26}
                    />
                    <span>{queueTierName(subscription.tierKey)} Plan</span>
                  </SettingsSectionHeading>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-xl sm:text-2xl font-black text-purple-900 dark:text-purple-200">
                    {money(subscription.lockedMonthlyPriceNgn)}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400"> / month</span>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Locked subscription rate
                  </p>
                </div>
              </div>

              {/* Cycle Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-purple-200/60 dark:border-purple-800/60">
                <div className="rounded-xl bg-white/60 dark:bg-slate-900/40 p-3 shadow-sm">
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Current Period</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white mt-0.5">
                    {date(subscription.currentPeriodStart)} — {date(subscription.currentPeriodEnd)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/60 dark:bg-slate-900/40 p-3 shadow-sm">
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Renewal Status</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white mt-0.5">
                    {subscription.cancelAtPeriodEnd
                      ? 'Stopping at period end'
                      : 'Monthly on Lagos anniversary'}
                  </p>
                </div>
                <div className="rounded-xl bg-white/60 dark:bg-slate-900/40 p-3 shadow-sm">
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Next Scheduled Tier</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white mt-0.5">
                    {subscription.pendingTierKey
                      ? queueTierName(subscription.pendingTierKey)
                      : queueTierName(subscription.tierKey)}
                  </p>
                </div>
              </div>

              {/* Recovery Banner if Past Due */}
              {subscription.pendingTierKey ? (
                <p>
                  Next renewal: {queueTierName(subscription.pendingTierKey)}
                  {typeof subscription.pendingMonthlyPriceNgn === 'number'
                    ? ` at ${money(subscription.pendingMonthlyPriceNgn)} monthly, as approved.`
                    : '. Review the approved renewal price before paying.'}
                </p>
              ) : null}
              {subscription.recoveryUntil ? (
                <div className="rounded-xl bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                  <p className="font-semibold">⚠️ Payment Recovery Period Active</p>
                  <p className="mt-1">
                    Automatic retry attempts occur on days 1, 3, and 7 until {date(subscription.recoveryUntil)}, preserving your locked rate. Until it is recovered, your brand is on the free plan: 1 active custom order at a time.
                  </p>
                </div>
              ) : null}

              {/* Management Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSection('cards')}
                  >
                    💳 Manage Payment Methods
                  </Button>
                </div>
                {canManage && !subscription.cancelAtPeriodEnd ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void cancel()}
                    className="text-red-600 hover:text-red-700 dark:text-red-400"
                  >
                    Stop automatic renewal
                  </Button>
                ) : null}
              </div>
            </div>
          ) : !billing.isPending && !billing.isError ? (
            <div className="wiez-card-base wiez-shade-9 rounded-3xl p-5 sm:p-7 space-y-5 border-0" data-settings-section>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                      Current Atelier Mode
                    </span>
                    <SubscriptionTierBadge
                      tierKey="CREATIVE_FREE"
                      size={16}
                      labelOverride="ACTIVE FREE TIER"
                    />
                  </div>
                  <SettingsSectionHeading className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2.5">
                    <SubscriptionTierBadge tierKey="CREATIVE_FREE" variant="icon" size={26} />
                    <span>ARU Creative Free Plan</span>
                  </SettingsSectionHeading>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Essential creative pipeline for independent designers & ateliers.
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-2xl sm:text-3xl font-black text-purple-900 dark:text-purple-200">
                    ₦0
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400"> / month</span>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ Always free
                  </p>
                </div>
              </div>

              {/* 4 Well-Designed Mini Benefit Cards - Space Managed Tightly */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-2 border-t border-purple-200/50 dark:border-purple-800/40">
                <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 p-3 sm:p-3.5 shadow-sm border-0 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-purple-600 dark:text-purple-400 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Intake Capacity</span>
                    <span>✂️</span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white">1 Custom Order</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Active bespoke slot</div>
                </div>

                <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 p-3 sm:p-3.5 shadow-sm border-0 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-purple-600 dark:text-purple-400 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Discovery</span>
                    <span>✨</span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white">Runway Feed</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Global buyer visibility</div>
                </div>

                <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 p-3 sm:p-3.5 shadow-sm border-0 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-purple-600 dark:text-purple-400 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Communication</span>
                    <span>💬</span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white">Direct Chat</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Unlimited client messaging</div>
                </div>

                <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 p-3 sm:p-3.5 shadow-sm border-0 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-purple-600 dark:text-purple-400 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Storefront</span>
                    <span>🏷️</span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-white">Standard Fee</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Pay only when you sell</div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Admin Assigned Offer */}
          {billing.data?.assignedTierKey ? (
            <div className="wiez-card-base wiez-shade-10 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-purple-700 dark:text-purple-300">
                  Special Offer Available
                </p>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">
                  An administrator has assigned a {queueTierName(billing.data.assignedTierKey)} offer to your brand.
                </p>
              </div>
              <Button
                variant="brand"
                size="sm"
                disabled={busy || !canManage}
                onClick={() => void loadPreview(billing.data!.assignedTierKey!)}
              >
                Review Assigned Offer
              </Button>
            </div>
          ) : null}

          {/* Tier Cards Grid (ITEM 25) */}
          <div id="billing-tiers" className="scroll-mt-24">
            <div className="mb-4">
              <SettingsSectionHeading className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                Available Studio Tiers
              </SettingsSectionHeading>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Choose the capacity tier that fits your bespoke atelier pipeline.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 md:py-3">
              {tiers.map((tier, idx) => {
                const isCurrent = subscription?.tierKey === tier.tierKey;
                const isSelected = selectedTier === tier.tierKey;
                const isAru = tier.tierKey === 'ARU';
                const isIgwe = tier.tierKey === 'IGWE';
                const shadeClass = `wiez-shade-${idx + 1}`;

                return (
                  <div
                    key={tier.tierKey}
                    data-current-plan={isCurrent ? '' : undefined}
                    className={`wiez-card-base ${shadeClass} rounded-3xl flex flex-col justify-between border-0 transition-all duration-300 ${
                      // The active plan is shown by size alone (no highlight colour or
                      // edge): larger on phones, and scaled up within a wider gap from
                      // tablet width so it never covers its neighbours.
                      isCurrent ? 'order-first p-6 md:order-none md:z-10 md:scale-[1.05]' : 'p-5 hover:scale-[1.015]'
                    } ${
                      isIgwe
                        ? 'bg-gradient-to-br from-amber-500/20 via-yellow-500/15 to-purple-600/20 dark:from-amber-600/35 dark:via-yellow-700/25 dark:to-purple-900/35 shadow-[0_4px_24px_-2px_rgba(245,158,11,0.25)]'
                        : isAru
                          ? 'bg-gradient-to-br from-fuchsia-500/20 via-purple-500/20 to-indigo-500/15 dark:from-fuchsia-900/40 dark:via-purple-900/35 dark:to-indigo-900/30 shadow-[0_4px_24px_-2px_rgba(217,70,239,0.25)]'
                          : tier.tierKey === 'ASO_OKE'
                            ? 'bg-gradient-to-br from-cyan-500/15 via-blue-500/15 to-purple-500/15 dark:from-cyan-900/35 dark:via-blue-900/30 dark:to-purple-900/25 shadow-[0_4px_20px_-2px_rgba(6,182,212,0.2)]'
                            : 'bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-transparent dark:from-indigo-900/30 dark:via-purple-900/20 dark:to-transparent'
                    } ${
                      isSelected
                        ? 'ring-2 ring-purple-500 shadow-[0_12px_32px_-4px_rgba(168,85,247,0.35)]'
                        : ''
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[24px]">
                        <SubscriptionTierBadge
                          tierKey={tier.tierKey}
                          size={16}
                          labelOverride={
                            isCurrent
                              ? 'CURRENT PLAN'
                              : isAru
                                ? 'POPULAR'
                                : isIgwe
                                  ? 'COUTURE'
                                  : undefined
                          }
                        />
                        {isCurrent ? (
                          <span className="border-b-2 border-current pb-0.5 text-xs font-extrabold tracking-wide text-[color:var(--wiez-text-primary)]">
                            {subscription?.status && subscription.status !== 'ACTIVE' ? String(subscription.status).replace(/_/g, ' ') : 'ACTIVE'}
                          </span>
                        ) : null}
                      </div>

                      {/* Title & Price */}
                      <div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                          <SubscriptionTierBadge
                            tierKey={tier.tierKey}
                            variant="icon"
                            size={20}
                          />
                          <span>{tier.label ?? tier.tierKey}</span>
                        </h3>
                        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                          <span className="text-2xl font-black bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 dark:from-purple-400 dark:via-indigo-400 dark:to-pink-400 bg-clip-text text-transparent">
                            {money(tier.monthlyPriceNgn)}
                          </span>
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 shrink-0">
                            / month
                          </span>
                        </div>
                      </div>

                      {/* Feature Highlights */}
                      <div className="space-y-2 pt-2 border-t border-purple-100 dark:border-purple-900/40 text-xs">
                        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span><strong>{tier.maxActive}</strong> Active custom orders</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span><strong>{tier.maxInDelivery}</strong> In-delivery orders</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span><strong>1</strong> Up Next staging slot</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                          <span className="text-emerald-500 font-bold">✓</span>
                          <span>Unlimited pending intake</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                          {tier.queueJumpAllowed ? (
                            <>
                              <span className="text-purple-600 dark:text-purple-400 font-bold">⚡</span>
                              <span className="font-semibold text-purple-700 dark:text-purple-300">
                                Paid queue jumps enabled
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-gray-400">—</span>
                              <span className="text-gray-400">No paid queue jumps</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-5 relative">
                      {isCurrent ? (
                        <Button
                          variant="secondary"
                          fullWidth
                          size="sm"
                          disabled
                          className="opacity-75 cursor-default border-0"
                        >
                          Current Plan
                        </Button>
                      ) : storeLocked ? (
                        <div className="space-y-1">
                          <Button
                            variant="secondary"
                            fullWidth
                            size="sm"
                            onClick={() => navigate('/studio/store/essentials')}
                          >
                            Set up store
                          </Button>
                          <p className="text-[10px] text-center text-amber-600 dark:text-amber-400 font-medium">
                            Plans need a published store
                          </p>
                        </div>
                      ) : !isBrandVerified ? (
                        <div className="space-y-1">
                          <Button
                            variant={isAru || isIgwe ? 'brand' : 'primary'}
                            fullWidth
                            size="sm"
                            onClick={() => navigate('/studio/verification')}
                            className="neu-pressed-button bg-purple-600 hover:bg-purple-500 text-white font-bold border-0"
                          >
                            Upgrade
                          </Button>
                          <p className="text-[10px] text-center text-amber-600 dark:text-amber-400 font-medium">
                            Brand verification required for upgrades
                          </p>
                        </div>
                      ) : (
                        <Button
                          variant={isAru || isIgwe ? 'brand' : 'primary'}
                          fullWidth
                          size="sm"
                          disabled={!canManage || busy}
                          onClick={() => void loadPreview(tier.tierKey)}
                          className="neu-pressed-button bg-purple-600 hover:bg-purple-500 text-white font-bold border-0"
                        >
                          {isSelected ? 'Selected' : 'Upgrade'}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Feature Comparison Matrix (ITEM 26) */}
          <div className="wiez-card-base wiez-shade-10 rounded-3xl p-5 sm:p-7 space-y-4" data-settings-section>
            <div>
              <SettingsSectionHeading as="h3" className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                Detailed Tier Comparison
              </SettingsSectionHeading>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Understand full capacity and queue privileges across all four ARU tiers.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-purple-200 dark:border-purple-800/60">
                    <th className="py-3 pr-4 font-bold text-gray-700 dark:text-gray-200">Capability</th>
                    <th className="py-3 px-3 font-bold text-gray-900 dark:text-white">Thread</th>
                    <th className="py-3 px-3 font-bold text-gray-900 dark:text-white">Aso-oke</th>
                    <th className="py-3 px-3 font-bold text-purple-700 dark:text-purple-300">Aru (Popular)</th>
                    <th className="py-3 px-3 font-bold text-gray-900 dark:text-white">Igwe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-100 dark:divide-purple-900/30">
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Monthly Rate</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">₦10,000</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">₦15,000</td>
                    <td className="py-3 px-3 font-bold text-purple-700 dark:text-purple-300">₦30,000</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">₦50,000</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Active Custom Orders</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">2 active</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">3 active</td>
                    <td className="py-3 px-3 font-semibold text-purple-700 dark:text-purple-300">4 active</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">6 active</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">In-Delivery Orders</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">2 in transit</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">4 in transit</td>
                    <td className="py-3 px-3 font-semibold text-purple-700 dark:text-purple-300">5 in transit</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">5 in transit</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Up Next Staging Slot</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">1 slot</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">1 slot</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">1 slot</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">1 slot</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Paid Queue Jumps (Priority Intake)</td>
                    <td className="py-3 px-3 text-gray-400">—</td>
                    <td className="py-3 px-3 text-gray-400">—</td>
                    <td className="py-3 px-3 font-bold text-purple-700 dark:text-purple-300">✓ Included</td>
                    <td className="py-3 px-3 font-bold text-emerald-600 dark:text-emerald-400">✓ Included</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Pending Request Storage</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Unlimited</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Unlimited</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Unlimited</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Unlimited</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-gray-600 dark:text-gray-300">Runway Discovery Weight</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Standard</td>
                    <td className="py-3 px-3 text-gray-700 dark:text-gray-200">Standard</td>
                    <td className="py-3 px-3 font-semibold text-purple-700 dark:text-purple-300">Elevated</td>
                    <td className="py-3 px-3 font-semibold text-gray-900 dark:text-white">Maximum</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-gray-500 dark:text-gray-400 pt-2 border-t border-purple-100 dark:border-purple-900/30">
              * Paid Queue Jumps allow clients to pay an optional 20% expedited surcharge to bypass normal queue intake, while keeping existing Up Next orders protected.
            </p>
          </div>

          {/* Checkout & Plan Review Drawer (ITEM 28) */}
          {preview ? (
            <div ref={previewPanel} tabIndex={-1} role="region" aria-label="Review plan change" data-settings-section className="space-y-5 py-5 animate-in fade-in duration-300 scroll-mt-24 outline-none">
              <div className="flex items-center justify-between">
                <SettingsSectionHeading as="h3" className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                  Review & Confirm Plan Change: {queueTierName(selectedTier)}
                </SettingsSectionHeading>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-200">
                  {preview.kind}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-white/70 dark:bg-slate-900/50 p-3.5 shadow-sm">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {preview.kind === 'DOWNGRADE' ? 'Due at Next Renewal' : 'Charge Due Now'}
                  </p>
                  <p className="text-xl font-black text-purple-900 dark:text-purple-200 mt-1">
                    {money(preview.amountNgn)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/70 dark:bg-slate-900/50 p-3.5 shadow-sm">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Effective Date</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white mt-1">
                    {date(preview.effectiveAt)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/70 dark:bg-slate-900/50 p-3.5 shadow-sm">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Billing Period Ends</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white mt-1">
                    {date(preview.periodEnd)}
                  </p>
                </div>
              </div>

              <p role="status" aria-live="polite">
                {quoteExpired
                  ? 'This price quote expired. Review a fresh price before paying.'
                  : 'Identity check passed. This price is held for five minutes: tick the box below to agree, then pay.'}
              </p>
              {quoteExpired ? (
                <Button variant="secondary" disabled={busy} onClick={() => void loadPreview(selectedTier)}>Review fresh price</Button>
              ) : null}
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                Upgrades take effect immediately upon payment confirmation with the difference prorated to the second for your remaining billing cycle. Downgrades take effect on your next Lagos billing anniversary without refunding the current period.
              </p>

              {/* Payment Method Selector */}
              <div className="rounded-2xl bg-white/50 dark:bg-slate-900/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Payment Method
                  </span>
                  <button
                    type="button"
                    onClick={() => setSection('cards')}
                    className="text-xs font-medium text-purple-600 hover:text-purple-700 dark:text-purple-400 underline"
                  >
                    Manage Cards
                  </button>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {selectedCard
                    ? 'Using your selected saved card'
                    : 'Using a new card in secure Paystack checkout'}
                </p>
              </div>

              {/* Legal Consent Checkbox */}
              <label className="flex items-start gap-3 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  checked={consent}
                  disabled={busy || quoteExpired}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                <span>
                  I authorize recurring monthly subscription charges for the chosen tier and accept the latest{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline text-purple-600 dark:text-purple-400"
                  >
                    Terms and Conditions
                  </Link>
                  ,{' '}
                  <Link
                    to="/seller-terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline text-purple-600 dark:text-purple-400"
                  >
                    Seller Terms
                  </Link>
                  , and{' '}
                  <Link
                    to="/payment-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline text-purple-600 dark:text-purple-400"
                  >
                    Payment and Subscription Policy
                  </Link>{' '}
                  ({LEGAL_PAGE_VERSION}).
                </span>
              </label>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <Button
                  variant="brand"
                  size="lg"
                  disabled={!consent || busy || !canManage || quoteExpired}
                  loading={busy}
                  onClick={() => void checkout()}
                >
                  Confirm & Proceed to Payment
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  disabled={busy}
                  onClick={() => {
                    setPreview(null);
                    setSelectedTier('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Pending Payment Verification Banner */}
      {pending?.reference ? (
        <div className="wiez-card-base wiez-shade-12 rounded-2xl p-5 space-y-3">
          <p className="text-xs font-mono break-all text-gray-600 dark:text-gray-400">
            Payment reference: {pending.reference}
          </p>
          <p role="status" className="text-xs sm:text-sm font-semibold text-purple-900 dark:text-purple-200">
            {verificationMessage ||
              'Checking the payment status from ARU server. Do not start another checkout.'}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="brand"
              size="sm"
              disabled={busy}
              onClick={() => void verify(pending.reference!)}
            >
              Verify Payment Status
            </Button>
            {pending.authorizationUrl || pending.providerAccessCode ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void launch(pending).catch(() =>
                    toast.error(
                      'Unable to open payment. Verify its status before retrying.',
                    ),
                  )
                }
              >
                Resume Payment Window
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* History Section */}
      {section === 'history' ? (
        <div className="space-y-6">
          <div className="wiez-card-base wiez-shade-10 rounded-3xl p-5 sm:p-7 space-y-4" data-settings-section>
            <SettingsSectionHeading className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              Recent Invoices & Payment Recovery
            </SettingsSectionHeading>
            {billing.data?.invoices.length === 0 ? (
              <p className="text-xs sm:text-sm text-gray-500">No subscription invoices yet.</p>
            ) : (
              <div className="divide-y divide-purple-100 dark:divide-purple-900/30">
                {billing.data?.invoices.map((invoice) => (
                  <article
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    key={invoice.id}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs sm:text-sm text-gray-900 dark:text-white">
                          {money(invoice.amountNgn)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            invoice.status === 'PAID'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {invoice.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        {date(invoice.createdAt)} · Ref: {invoice.reference ?? invoice.id}
                      </p>
                      {(invoice.paymentBreakdown || invoice.status === 'PAID') && <SubscriptionPaymentBreakdown recorded={invoice.paymentBreakdown} />}
                    </div>

                    <div className="flex items-center gap-2">
                      {invoice.authorizationUrl &&
                      canManage &&
                      ['ACTION_REQUIRED', 'PENDING'].includes(invoice.status) ? (
                        <Button
                          variant="brand"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            const target = approvedHostedPaymentUrl(invoice.authorizationUrl);
                            if (target) window.location.assign(target);
                            else toast.error(UNAPPROVED_PAYMENT_DESTINATION_MESSAGE);
                          }}
                        >
                          Complete Authorization
                        </Button>
                      ) : null}
                      {invoice.reference && canManage ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void verify(invoice.reference!)}
                        >
                          Verify
                        </Button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {(billing.data?.compensations?.length ?? 0) > 0 ? (
            <div className="wiez-card-base wiez-shade-1 rounded-3xl p-5 sm:p-7 space-y-4" data-settings-section>
              <SettingsSectionHeading className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                Subscription Payment Refunds
              </SettingsSectionHeading>
              <div className="divide-y divide-purple-100 dark:divide-purple-900/30">
                {billing.data?.compensations?.map((item) => (
                  <article key={item.reference} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs sm:text-sm text-gray-900 dark:text-white">
                        {money(item.amountNgn)}
                      </span>
                      <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                        {item.status}
                      </span>
                    </div>
                    <SubscriptionPaymentBreakdown recorded={item.paymentBreakdown} />
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      {item.reason || 'Captured payment could not be applied to this subscription.'}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {item.refundedAt
                        ? `Provider refund confirmed ${date(item.refundedAt)}. Bank arrival may take longer.`
                        : 'Refund processing is tracked separately. Do not pay again to resolve a pending refund.'}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {brandId && canManage ? (
            <SubscriptionHistory brandId={brandId} ownerId={profile?.id} />
          ) : null}
        </div>
      ) : null}

      {/* Cards Section */}
      {section === 'cards' && brandId && canManage ? (
        <SubscriptionPaymentMethods
          key={brandId}
          brandId={brandId}
          renewalCardId={subscription?.savedPaymentMethodId}
          selectedCardId={selectedCard}
          onSelect={(id) => {
            setSelectedCard(id);
            setConsent(false);
          }}
          hasSubscription={Boolean(
            subscription &&
              ['ACTIVE', 'PAST_DUE'].includes(subscription.status),
          )}
        />
      ) : null}
    </div>
  );
}
