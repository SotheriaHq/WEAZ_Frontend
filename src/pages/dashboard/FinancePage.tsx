import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import {
  PAYOUT_ACCOUNT_SETTINGS_PATH,
  resolvePayoutAccountIssue,
} from '@/lib/payoutAccountIssue';
import { brandApi, type PayoutChallenge } from '@/api/BrandApi';
import PayoutConfirmDialog from '@/components/payouts/PayoutConfirmDialog';
import { showNotice } from '@/components/ui/NoticeModal';
import { customOrdersBrandApi, type CustomOrderDetail } from '@/api/CustomOrderApi';
import { getStoreStatus } from '@/api/StoreApi';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import Modal from '@/components/ui/Modal';
import { useCachedResource } from '@/hooks/useCachedResource';
import { queryKeys } from '@/query/queryKeys';
import type { RootState } from '@/store';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { releasedFundsIconDef } from '@/components/icons/definitions/released-funds';
import { reservedFundsIconDef } from '@/components/icons/definitions/reserved-funds';
import { bankPayoutIconDef } from '@/components/icons/definitions/bank-payout';
import { incomingCreditsIconDef } from '@/components/icons/definitions/incoming-credits';
import { heldFundsIconDef } from '@/components/icons/definitions/held-funds';
import { frozenFundsIconDef } from '@/components/icons/definitions/frozen-funds';
import { customMadeIconDef } from '@/components/icons/definitions/custom-made';
import { formatCustomOrderCode } from '@/components/custom-orders/customOrderFormatting';

const STATUS_THEME: Record<string, string> = {
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
  APPROVED: 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200',
  PROCESSING: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200',
  PAID: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  FAILED: 'bg-rose-100 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200',
  REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200',
  ON_HOLD: 'bg-orange-100 text-orange-800 dark:bg-orange-500/10 dark:text-orange-200',
  RECONCILIATION_REVIEW:
    'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/10 dark:text-fuchsia-200',
};

const STATUS_EMOJI: Record<string, string> = {
  PENDING_APPROVAL: '⏳',
  APPROVED: '🧾',
  PROCESSING: '🏦',
  PAID: '✅',
  FAILED: '⚠️',
  REJECTED: '⛔',
  ON_HOLD: '🧊',
  RECONCILIATION_REVIEW: '🧮',
};

const INCOMING_STAGE_THEME: Record<string, string> = {
  SHIPPED_RELEASE: 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200',
  DELIVERED_RELEASE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  ACCEPTED_RELEASE: 'bg-violet-100 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200',
  RELEASE: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200',
  PAYMENT: 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
};

const INCOMING_STAGE_EMOJI: Record<string, string> = {
  SHIPPED_RELEASE: '🚚',
  DELIVERED_RELEASE: '✅',
  ACCEPTED_RELEASE: '🤝',
  RELEASE: '💸',
  PAYMENT: '💳',
};

type FinanceOverview = {
  currency: string;
  availableBalance: number;
  releasedBalance: number;
  reservedPayoutBalance: number;
  paidOutBalance: number;
  incomingCredits: number;
  totalOrders: number;
  activeEscrowHolds?: number;
  queuedCustomAllocations?: number;
  queuedCustomHeldAmount?: number;
  queuedCustomOrderCount?: number;
  pendingRefundAmount?: number;
  negativeBalance: boolean;
};

type PayoutRow = {
  id: string | number;
  reference?: string;
  createdAt: string | number;
  amount?: string | number;
  status: string;
};

type IncomingTransaction = {
  id: string;
  amount: number | string;
  grossAmount?: number | string;
  commissionAmount?: number | string;
  netAmount?: number | string;
  currency: string;
  createdAt: string;
  title?: string | null;
  counterparty?: string | null;
  description?: string | null;
  stage?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
};

type HeldFundsItem = {
  id: string;
  holdType: string;
  queueLane?: string | null;
  queueJumpHeldAmount?: number | string;
  referenceId?: string | null;
  title: string;
  counterparty?: string | null;
  currency: string;
  grossAmount: number | string;
  commissionAmount?: number | string;
  netBrandAmount?: number | string;
  releasedGrossAmount?: number | string;
  releasedNetAmount: number | string;
  heldGrossAmount?: number | string;
  heldNetAmount: number | string;
  status: string;
  nextReleaseAt?: string | null;
  releaseCondition?: string | null;
  frozenReason?: string | null;
};

type FinanceReceiptRow = {
  label: string;
  value: string;
  tone?: string;
  emphasized?: boolean;
};

const formatReferenceLabel = (referenceType?: string | null) => {
  const normalized = String(referenceType || 'ORDER').trim();
  if (!normalized) return 'Standard order';
  if (normalized.toUpperCase() === 'CUSTOMORDER') return 'Custom order';
  if (normalized.toUpperCase() === 'ORDER') return 'Standard order';
  return normalized.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').trim();
};

const getReferenceTone = (referenceType?: string | null) => {
  const normalized = String(referenceType || '').trim().toUpperCase();
  if (normalized === 'CUSTOMORDER') {
    return 'bg-violet-100 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200';
  }
  if (normalized === 'ORDER') {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200';
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-200';
};

const isCustomReference = (referenceType?: string | null) =>
  String(referenceType ?? '').trim().toUpperCase().replaceAll('_', '') === 'CUSTOMORDER';

const formatReferenceCode = (referenceId?: string | null, referenceType?: string | null) =>
  referenceId
    ? isCustomReference(referenceType) ? formatCustomOrderCode(referenceId) : `#${String(referenceId).slice(0, 8).toUpperCase()}`
    : null;

const formatFinanceReferenceText = (text: string | null | undefined, transaction: IncomingTransaction) => {
  if (!text) return text;
  const id = transaction.referenceId;
  const type = String(transaction.referenceType ?? '').trim().toUpperCase();
  const code = formatReferenceCode(id, type);
  if (!id || !code || !['ORDER', 'CUSTOMORDER'].includes(type) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return text;
  // Rewrite only the matching order identifier in known ledger display strings; never change stored entries or unrelated text.
  return text.replaceAll(id, code).replaceAll(id.toUpperCase(), code);
};

const normalizeHoldType = (value?: string | null) => String(value || '').trim().toUpperCase();

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const formatHoldTypeLabel = (value?: string | null) => {
  const normalized = normalizeHoldType(value);
  if (normalized === 'CUSTOM_ORDER') return 'Custom order';
  if (normalized === 'STANDARD_ORDER') return 'Standard order';
  return normalized.replaceAll('_', ' ').trim() || 'Order hold';
};

const formatIncomingStageLabel = (stage?: string | null) =>
  String(stage || 'PAYMENT')
    .trim()
    .toUpperCase()
    .replaceAll('_', ' ');

const buildSellerReceiptStates = (transaction: IncomingTransaction) => {
  const stage = String(transaction.stage || 'PAYMENT').trim().toUpperCase();
  const releaseLabel = formatIncomingStageLabel(stage);

  return [
    {
      label: 'Buyer payment captured',
      detail: 'The buyer completed payment for this order.',
      complete: true,
    },
    {
      label: 'Escrow recorded',
      detail: 'ARU recorded the funds and prepared them for the release workflow.',
      complete: true,
    },
    {
      label: releaseLabel,
      detail:
        stage === 'PAYMENT'
          ? 'This credit was posted directly from the payment event.'
          : `This credit was released when the ${releaseLabel.toLowerCase()} milestone was reached.`,
      complete: true,
    },
    {
      label: 'Brand wallet credited',
      detail: 'This amount is now reflected in your brand finance ledger.',
      complete: true,
    },
  ];
};

const toArrayOrItems = <T,>(value: any): T[] =>
  Array.isArray(value?.items) ? value.items : Array.isArray(value) ? value : [];

const toFinanceItems = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) return value as T[];
  const items = (value as {items?: unknown} | null)?.items;
  if (Array.isArray(items)) return items as T[];
  throw new Error('Finance list unavailable');
};

const FinancePage: React.FC = () => {
  const navigate = useNavigate();
  const [balanceInfoOpen, setBalanceInfoOpen] = useState(false);
  const [heldInfoOpen, setHeldInfoOpen] = useState(false);
  const user = useSelector((state: RootState) => state.user.profile);
  const [requesting, setRequesting] = useState(false);
  const [payoutChallenge, setPayoutChallenge] = useState<PayoutChallenge | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<IncomingTransaction | null>(null);
  const [selectedHeldFund, setSelectedHeldFund] = useState<HeldFundsItem | null>(null);
  const [selectedHeldStandardOrder, setSelectedHeldStandardOrder] = useState<any | null>(null);
  const [selectedHeldCustomOrder, setSelectedHeldCustomOrder] = useState<CustomOrderDetail | null>(null);
  const [heldDetailLoading, setHeldDetailLoading] = useState(false);
  const [heldDetailError, setHeldDetailError] = useState<string | null>(null);

  const financeKey = queryKeys.brand.finance(user?.id);
  const store = useCachedResource({
    queryKey: [...financeKey, 'store'],
    queryFn: () => getStoreStatus(),
    enabled: Boolean(user?.id),
    retainPreviousData: false,
  });
  const brandId = store.data?.brandId ?? null;
  const sectionKey = [...financeKey, brandId];
  const sectionOptions = { enabled: Boolean(brandId && user?.id), retainPreviousData: false };
  const balanceResource = useCachedResource<FinanceOverview | null>({
    ...sectionOptions,
    queryKey: [...sectionKey, 'balance'],
    queryFn: async () => {
      const overviewData = await brandApi.getPayoutOverview(brandId!);
      return overviewData
          ? {
              currency: overviewData.currency || 'NGN',
              availableBalance: Number(overviewData.availableBalance || 0),
              releasedBalance: Number(overviewData.releasedBalance || 0),
              reservedPayoutBalance: Number(overviewData.reservedPayoutBalance || 0),
              paidOutBalance: Number(overviewData.paidOutBalance || 0),
              incomingCredits: Number(overviewData.incomingCredits || 0),
              totalOrders: Number(overviewData.totalOrders || 0),
              activeEscrowHolds: Number(overviewData.activeEscrowHolds || 0),
              queuedCustomAllocations: Number(overviewData.queuedCustomAllocations || 0),
              queuedCustomHeldAmount: Number(overviewData.queuedCustomHeldAmount || 0),
              queuedCustomOrderCount: Number(overviewData.queuedCustomOrderCount || 0),
              pendingRefundAmount: Number(overviewData.pendingRefundAmount || 0),
              negativeBalance: Boolean(overviewData.negativeBalance),
            }
          : null;
    },
  });
  const payoutsResource = useCachedResource({
    ...sectionOptions,
    queryKey: [...sectionKey, 'payouts'],
    queryFn: async () => toArrayOrItems<PayoutRow>(await brandApi.getPayouts(brandId!)),
  });
  const incomingResource = useCachedResource({
    ...sectionOptions,
    queryKey: [...sectionKey, 'incoming'],
    queryFn: async () => toFinanceItems<IncomingTransaction>(
      await brandApi.getIncomingTransactions(brandId!, { page: 1, limit: 20 }),
    ),
  });
  const heldResource = useCachedResource({
    ...sectionOptions,
    queryKey: [...sectionKey, 'held'],
    queryFn: async () => toFinanceItems<HeldFundsItem>(
      await brandApi.getHeldFunds(brandId!, { page: 1, limit: 20 }),
    ),
  });

  const loading = store.loading || balanceResource.loading;
  const overview = balanceResource.data ?? null;
  const payouts = payoutsResource.data ?? [];
  const incomingTransactions = incomingResource.data ?? [];
  const heldFunds = heldResource.data ?? [];
  const refetchFinance = () => Promise.all([
    balanceResource.refetch(), payoutsResource.refetch(), incomingResource.refetch(), heldResource.refetch(),
  ]);

  const availableBalance = overview?.availableBalance ?? 0;
  const currency = overview?.currency || 'NGN';
  const totalIncomingAmount = useMemo(
    () => incomingTransactions.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [incomingTransactions],
  );
  const acceptedReleaseByCustomOrderId = useMemo(() => {
    const map = new Map<
      string,
      { gross: number; commission: number; net: number; currency: string }
    >();

    for (const transaction of incomingTransactions) {
      const referenceType = String(transaction.referenceType || '').trim().toUpperCase();
      const stage = String(transaction.stage || '').trim().toUpperCase();
      const referenceId = String(transaction.referenceId || '').trim();

      if (referenceType !== 'CUSTOMORDER' || stage !== 'ACCEPTED_RELEASE' || !referenceId) {
        continue;
      }

      const current = map.get(referenceId) ?? {
        gross: 0,
        commission: 0,
        net: 0,
        currency: transaction.currency || currency,
      };

      current.gross += Number(transaction.grossAmount ?? transaction.amount ?? 0);
      current.commission += Number(transaction.commissionAmount ?? 0);
      current.net += Number(transaction.netAmount ?? transaction.amount ?? 0);
      if (transaction.currency) {
        current.currency = transaction.currency;
      }

      map.set(referenceId, current);
    }

    return map;
  }, [currency, incomingTransactions]);

  const displayHeldFunds = useMemo(() => {
    return heldFunds.map((hold) => {
      const holdType = normalizeHoldType(hold.holdType);
      if (holdType !== 'CUSTOM_ORDER') {
        return hold;
      }

      const currentReleasedNet = Number(hold.releasedNetAmount || 0);
      if (currentReleasedNet > 0) {
        return hold;
      }

      const referenceId = String(hold.referenceId || '').trim();
      if (!referenceId) {
        return hold;
      }

      const acceptedRelease = acceptedReleaseByCustomOrderId.get(referenceId);
      if (!acceptedRelease) {
        return hold;
      }

      const heldGrossAmount = Number(hold.heldGrossAmount ?? hold.grossAmount ?? 0);
      const heldNetAmount = Number(hold.heldNetAmount || 0);
      const heldCommissionAmount = Number(hold.commissionAmount || 0);

      const releasedGrossAmount = roundMoney(acceptedRelease.gross);
      const releasedNetAmount = roundMoney(acceptedRelease.net);
      const grossAmount = roundMoney(heldGrossAmount + releasedGrossAmount);
      const commissionAmount = roundMoney(heldCommissionAmount + acceptedRelease.commission);
      const netBrandAmount = roundMoney(heldNetAmount + releasedNetAmount);

      return {
        ...hold,
        currency: hold.currency || acceptedRelease.currency,
        grossAmount,
        commissionAmount,
        netBrandAmount,
        heldGrossAmount: roundMoney(heldGrossAmount),
        releasedGrossAmount,
        releasedNetAmount,
      };
    });
  }, [acceptedReleaseByCustomOrderId, heldFunds]);

  const formatCurrency = useCallback(
    (value: number, activeCurrency = currency) =>
      new Intl.NumberFormat('en-NG', { style: 'currency', currency: activeCurrency }).format(value),
    [currency],
  );

  const heldBreakdown = useMemo(() => {
    if (!selectedHeldFund) return null;

    const holdType = normalizeHoldType(selectedHeldFund.holdType);
    const holdGross = Number(selectedHeldFund.grossAmount || 0);
    const releasedGross = Number(selectedHeldFund.releasedGrossAmount ?? 0);
    const heldGross = Number(
      selectedHeldFund.heldGrossAmount ?? Math.max(holdGross - releasedGross, 0),
    );
    const releasedNet = Number(selectedHeldFund.releasedNetAmount || 0);
    const heldNet = Number(selectedHeldFund.heldNetAmount || 0);
    const netBrandTotal = Number(selectedHeldFund.netBrandAmount ?? releasedNet + heldNet);
    const commissionTotal = Number(
      selectedHeldFund.commissionAmount ?? Math.max(holdGross - netBrandTotal, 0),
    );
    const buyerPaidTotal =
      holdType === 'CUSTOM_ORDER'
        ? Number(selectedHeldCustomOrder?.buyerPriceSummary?.grandTotal ?? holdGross)
        : Number(
            selectedHeldStandardOrder?.financeBreakdown?.grossAmount ??
              selectedHeldStandardOrder?.totalAmount ??
              holdGross,
          );

    return {
      holdType,
      holdGross,
      releasedGross,
      heldGross,
      releasedNet,
      heldNet,
      commissionTotal,
      netBrandTotal,
      buyerPaidTotal,
    };
  }, [selectedHeldCustomOrder, selectedHeldFund, selectedHeldStandardOrder]);

  const heldOrderFinanceRows = useMemo<FinanceReceiptRow[]>(() => {
    if (!heldBreakdown || !selectedHeldFund) return [];

    const activeCurrency = selectedHeldFund.currency || currency;

    if (heldBreakdown.holdType === 'CUSTOM_ORDER') {
      const summary = selectedHeldCustomOrder?.buyerPriceSummary;
      const subtotal = Number(
        summary?.subtotal ??
          Math.max(
            heldBreakdown.buyerPaidTotal -
              Number(summary?.shippingFee ?? 0) -
              Number(summary?.rushFee ?? 0),
            0,
          ),
      );

      const rows: FinanceReceiptRow[] = [
        {
          label: 'Item subtotal',
          value: formatCurrency(subtotal, summary?.currency || activeCurrency),
        },
        {
          label: 'Delivery fee',
          value: formatCurrency(
            Number(summary?.shippingFee ?? 0),
            summary?.currency || activeCurrency,
          ),
        },
      ];

      if (summary?.rushFee != null) {
        rows.push({
          label: 'Rush fee',
          value: formatCurrency(
            Number(summary.rushFee || 0),
            summary.currency || activeCurrency,
          ),
        });
      }

      rows.push({
        label: 'Buyer paid total',
        value: formatCurrency(heldBreakdown.buyerPaidTotal, summary?.currency || activeCurrency),
        emphasized: true,
      });

      return rows;
    }

    const financeBreakdown = selectedHeldStandardOrder?.financeBreakdown;
    return [
      {
        label: 'Item subtotal',
        value: formatCurrency(
          Number(financeBreakdown?.itemSubtotal ?? 0),
          activeCurrency,
        ),
      },
      {
        label: 'Delivery fee',
        value: formatCurrency(
          Number(financeBreakdown?.shippingAmount ?? selectedHeldStandardOrder?.shippingCost ?? 0),
          activeCurrency,
        ),
      },
      {
        label: 'Discount',
        value: formatCurrency(
          Number(financeBreakdown?.discountAmount ?? selectedHeldStandardOrder?.discountAmount ?? 0),
          activeCurrency,
        ),
      },
      {
        label: 'Buyer paid total',
        value: formatCurrency(heldBreakdown.buyerPaidTotal, activeCurrency),
        emphasized: true,
      },
    ];
  }, [
    currency,
    formatCurrency,
    heldBreakdown,
    selectedHeldCustomOrder?.buyerPriceSummary,
    selectedHeldFund,
    selectedHeldStandardOrder,
  ]);

  const heldEscrowAllocationRows = useMemo<FinanceReceiptRow[]>(() => {
    if (!heldBreakdown || !selectedHeldFund) return [];
    const activeCurrency = selectedHeldFund.currency || currency;

    return [
      {
        label: 'Gross tracked in escrow',
        value: formatCurrency(heldBreakdown.holdGross, activeCurrency),
      },
      {
        label: 'Platform commission',
        value: formatCurrency(heldBreakdown.commissionTotal, activeCurrency),
        tone: 'text-rose-600 dark:text-rose-300',
      },
      {
        label: 'Brand net total',
        value: formatCurrency(heldBreakdown.netBrandTotal, activeCurrency),
        tone: 'text-emerald-600 dark:text-emerald-300',
      },
      {
        label: 'Released to brand',
        value: formatCurrency(heldBreakdown.releasedNet, activeCurrency),
        tone: 'text-sky-600 dark:text-sky-300',
      },
      {
        label: 'Still held for brand',
        value: formatCurrency(heldBreakdown.heldNet, activeCurrency),
        tone: 'text-amber-700 dark:text-amber-300',
        emphasized: true,
      },
    ];
  }, [currency, formatCurrency, heldBreakdown, selectedHeldFund]);

  const heldCustomReleaseRows = useMemo<FinanceReceiptRow[]>(() => {
    if (!heldBreakdown || heldBreakdown.holdType !== 'CUSTOM_ORDER' || !selectedHeldFund) {
      return [];
    }

    const activeCurrency =
      selectedHeldCustomOrder?.buyerPriceSummary.currency ||
      selectedHeldFund.currency ||
      currency;

    return [
      {
        label: 'Released gross tranche',
        value: formatCurrency(heldBreakdown.releasedGross, activeCurrency),
      },
      {
        label: 'Held gross tranche',
        value: formatCurrency(heldBreakdown.heldGross, activeCurrency),
      },
    ];
  }, [currency, formatCurrency, heldBreakdown, selectedHeldCustomOrder, selectedHeldFund]);

  const canRequestPayout = useMemo(
    () => Boolean(brandId) && !loading && !balanceResource.error && !requesting && availableBalance >= 5000,
    [availableBalance, balanceResource.error, brandId, loading, requesting],
  );

  const handleRequestPayout = async () => {
    if (!brandId) return;
    if (availableBalance < 5000) {
      toast.error('Minimum payout amount is ₦5,000');
      return;
    }

    setRequesting(true);
    try {
      const challenge = await brandApi.requestPayout(brandId, availableBalance);
      setPayoutChallenge(challenge);
      toast.success(`Confirmation code sent to ${challenge.emailHint}`);
    } catch (error: any) {
      const issue = resolvePayoutAccountIssue(error);
      if (issue) {
        showNotice({
          tone: 'action',
          emoji: '🏦',
          title: issue.title,
          message: issue.message,
          detail: `Your ${formatCurrency(availableBalance)} stays in your available balance while you do this. Nothing is lost.`,
          action: {
            label: issue.ctaLabel,
            onSelect: () => navigate(PAYOUT_ACCOUNT_SETTINGS_PATH),
          },
        });
        return;
      }
      toast.error(error?.response?.data?.message || 'Failed to request payout');
    } finally {
      setRequesting(false);
    }
  };

  const openHeldFundDetail = useCallback(
    async (hold: HeldFundsItem) => {
      setSelectedHeldFund(hold);
      setSelectedHeldStandardOrder(null);
      setSelectedHeldCustomOrder(null);
      setHeldDetailError(null);

      if (!brandId || !hold.referenceId) {
        setHeldDetailLoading(false);
        return;
      }

      setHeldDetailLoading(true);
      try {
        const holdType = normalizeHoldType(hold.holdType);
        if (holdType === 'CUSTOM_ORDER') {
          const detail = await customOrdersBrandApi.getById(brandId, hold.referenceId);
          setSelectedHeldCustomOrder(detail);
        } else if (holdType === 'STANDARD_ORDER') {
          const detail = await brandApi.getOrderDetail(brandId, hold.referenceId);
          setSelectedHeldStandardOrder(detail);
        }
      } catch (error: any) {
        setHeldDetailError(error?.response?.data?.message || 'Unable to load this hold breakdown right now.');
      } finally {
        setHeldDetailLoading(false);
      }
    },
    [brandId],
  );

  const balanceFigures = [
    {
      label: 'Released',
      iconDef: releasedFundsIconDef,
      value: overview?.releasedBalance ?? 0,
      note: 'Unlocked by milestones',
    },
    {
      label: 'Reserved',
      iconDef: reservedFundsIconDef,
      value: overview?.reservedPayoutBalance ?? 0,
      note: 'In payout flow',
    },
    {
      label: 'Paid out',
      iconDef: bankPayoutIconDef,
      value: overview?.paidOutBalance ?? 0,
      note: 'Settled to bank',
    },
    {
      label: 'Incoming',
      iconDef: incomingCreditsIconDef,
      value: overview?.incomingCredits ?? totalIncomingAmount,
      note: `${overview?.totalOrders ?? 0} paid order${(overview?.totalOrders ?? 0) === 1 ? '' : 's'}`,
    },
    {
      label: 'Waiting orders',
      iconDef: heldFundsIconDef,
      value: overview?.queuedCustomHeldAmount ?? 0,
      note: `${overview?.queuedCustomOrderCount ?? 0} not started`,
    },
    {
      label: 'Refunds processing',
      iconDef: heldFundsIconDef,
      value: overview?.pendingRefundAmount ?? 0,
      note: 'Not yet returned',
    },
  ];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <h1 className="sr-only">Finance</h1>

      {store.error ? <FinanceRetry label="store" retry={store.refetch} /> : null}

      <section
        aria-label="Balance summary"
        className="wiez-card-base wiez-shade-9 rounded-2xl border-0 p-3 text-slate-900 shadow-sm dark:text-white sm:p-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-purple-800 dark:text-purple-200">Available balance</h2>
              <FinanceInfoButton label="About available balance" controls="finance-balance-info" open={balanceInfoOpen} onToggle={() => setBalanceInfoOpen((open) => !open)} />
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  availableBalance >= 5000 ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-purple-500/10 text-purple-800 dark:text-purple-200'
                }`}
              >
                {availableBalance >= 5000 ? '✓ Ready to payout' : 'Minimum payout ₦5,000'}
              </span>
            </div>
            <p className="mt-1 break-words text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
              {!overview ? '—' : formatCurrency(availableBalance)}
            </p>
            {overview?.negativeBalance ? (
              <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                Negative — new releases will offset recovery automatically.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleRequestPayout}
            disabled={!canRequestPayout}
            className="min-h-11 rounded-full bg-purple-600 px-5 text-sm font-bold text-white shadow-md transition-opacity hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {requesting ? 'Submitting…' : 'Request payout ›'}
          </button>
        </div>

        <div id="finance-balance-info" hidden={!balanceInfoOpen} className="mt-2 space-y-1 rounded-lg bg-white/65 px-3 py-2 text-xs leading-5 text-slate-700 dark:bg-black/20 dark:text-white/80">
          <p>Money for waiting custom orders, including queue-jump fees, cannot be withdrawn until the order is Active.</p>
          <p>A refund that is processing has not reached the shopper yet.</p>
        </div>

        <div className="mt-2">
          <div className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-600 dark:text-white/70">
            <span>{overview ? `Payout threshold (${Math.round(Math.min(100, Math.max(0, availableBalance / 50)))}%)` : 'Payout threshold'}</span>
            <span>{overview ? (availableBalance >= 5000 ? 'Eligible' : `${formatCurrency(5000 - availableBalance)} left`) : '—'}</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-1 overflow-hidden rounded-full bg-purple-900/10 dark:bg-white/10">
            <div className={availableBalance >= 5000 ? 'h-full bg-emerald-600' : 'h-full bg-purple-600'} style={{ width: `${Math.min(100, Math.max(0, availableBalance / 50))}%` }} />
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {balanceFigures.map((figure) => (
            <div key={figure.label} className={`min-w-0 rounded-xl bg-white/65 px-3 py-2 dark:bg-black/20 ${figure.label === 'Waiting orders' || figure.label === 'Refunds processing' ? 'col-span-2' : ''}`}>
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-purple-800 dark:text-purple-200">
                <AruIconGlyph def={figure.iconDef} size={16} active />
                {figure.label}
              </dt>
              <dd className="mt-1 break-words text-base font-bold tabular-nums sm:text-lg">
                {!overview ? '—' : formatCurrency(figure.value)}
              </dd>
              <dd className="text-[11px] text-slate-600 dark:text-white/70">{figure.note}</dd>
            </div>
          ))}
        </dl>

        {balanceResource.error ? <FinanceRetry label="balance" retry={balanceResource.refetch} /> : null}

      </section>

      <section aria-labelledby="heldResource-heading" className="overflow-hidden rounded-2xl wiez-card-base wiez-shade-11">
        <div className="border-b border-gray-100 px-3 py-2 sm:px-4 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <div className="flex items-center gap-1">
              <h2 className="text-sm font-semibold" id="heldResource-heading">Held Funds</h2>
              <FinanceInfoButton label="About held funds" controls="finance-held-info" open={heldInfoOpen} onToggle={() => setHeldInfoOpen((open) => !open)} />
            </div>
            {heldResource.data !== undefined && <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="inline-flex items-center" aria-hidden="true">
                <AruIconGlyph def={heldFundsIconDef} size={16} />
              </span>
              {displayHeldFunds.length} hold{displayHeldFunds.length === 1 ? '' : 's'} shown
            </div>}
          </div>
        </div>
        <p id="finance-held-info" hidden={!heldInfoOpen} className="border-b border-gray-100 px-3 py-2 text-xs leading-5 text-gray-600 dark:border-gray-800 dark:text-gray-300">
          Escrowed funds that are still waiting on delivery confirmation, release milestones, or admin action.
        </p>
        {heldResource.error && displayHeldFunds.length > 0 ? <FinanceRetry label="held funds" retry={heldResource.refetch} /> : null}
        {displayHeldFunds.length > 0 ? <>
          <ul aria-label="Held funds on mobile" className="max-h-[min(24rem,60dvh)] min-w-0 divide-y divide-gray-100 overflow-y-auto overscroll-contain dark:divide-gray-800 xl:hidden">
            {displayHeldFunds.map((hold) => (
              <li key={hold.id} className="min-w-0">
                <button type="button" onClick={() => void openHeldFundDetail(hold)} className="block w-full min-w-0 px-3 py-2.5 text-left hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 dark:hover:bg-gray-800/40" aria-label={`View held funds: ${hold.title}`}>
                  <span className="block text-sm font-semibold leading-snug text-gray-900 [overflow-wrap:anywhere] dark:text-white">{hold.title}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
                    {[formatHoldTypeLabel(hold.holdType), formatReferenceCode(hold.referenceId, hold.holdType), hold.counterparty || 'Buyer'].filter(Boolean).join(' · ')}
                  </span>
                  <span className="mt-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="min-w-0 text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
                      Still held <strong className="font-bold tabular-nums text-[color:var(--wiez-action-brand)]">{formatCurrency(Number(hold.heldNetAmount || 0), hold.currency || currency)}</strong>
                    </span>
                    <span className={`font-semibold ${hold.status === 'FROZEN' ? 'text-rose-700 dark:text-rose-200' : 'text-amber-700 dark:text-amber-200'}`}>
                      {String(hold.status || 'HELD').replaceAll('_', ' ')}
                    </span>
                  </span>
                  {hold.queueLane ? <span className="mt-1 block text-xs text-violet-700 [overflow-wrap:anywhere] dark:text-violet-200">
                    Queue lane: {hold.queueLane.replaceAll('_', ' ')} · Priority fee held: {formatCurrency(Number(hold.queueJumpHeldAmount ?? 0), hold.currency || currency)}
                  </span> : null}
                  {hold.frozenReason ? <span className="mt-1 block text-xs text-rose-600 [overflow-wrap:anywhere] dark:text-rose-300">{hold.frozenReason}</span> : null}
                </button>
              </li>
            ))}
          </ul>
          <div role="region" aria-label="Held Funds list" tabIndex={0} className="hidden max-h-[min(22rem,55dvh)] overflow-auto overscroll-contain xl:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 sm:px-4 font-medium">Reference</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Buyer</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Gross</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Commission</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Released</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Still held</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Release rule</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {displayHeldFunds.map((hold) => (
                  <tr
                    key={hold.id}
                    tabIndex={0}
                    role="button"
                    onClick={() => {
                      void openHeldFundDetail(hold);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        void openHeldFundDetail(hold);
                      }
                    }}
                    className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-amber-400/30 dark:hover:bg-gray-800/40"
                  >
                    <td className="px-3 py-2 sm:px-4">
                      <div className="font-medium text-gray-900 dark:text-white">{hold.title}</div>
                      {hold.queueLane ? <p className="mt-1 text-xs font-semibold text-violet-700 dark:text-violet-200">Queue lane: {hold.queueLane.replaceAll('_', ' ')}. Priority fee held: {formatCurrency(Number(hold.queueJumpHeldAmount ?? 0), hold.currency || currency)}.</p> : null}
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {formatHoldTypeLabel(hold.holdType)} {hold.referenceId ? `• ${formatReferenceCode(hold.referenceId, hold.holdType)}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2 sm:px-4 text-gray-500 dark:text-gray-400">{hold.counterparty || 'Buyer'}</td>
                    <td className="px-3 py-2 sm:px-4 font-semibold tabular-nums text-gray-900 dark:text-white">
                      {formatCurrency(Number(hold.grossAmount || 0), hold.currency || currency)}
                    </td>
                    <td className="px-3 py-2 sm:px-4 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatCurrency(Number(hold.commissionAmount || 0), hold.currency || currency)}
                    </td>
                    <td className="px-3 py-2 sm:px-4 font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                      {formatCurrency(Number(hold.releasedNetAmount || 0), hold.currency || currency)}
                    </td>
                    <td className="px-3 py-2 sm:px-4 font-bold tabular-nums text-amber-700 dark:text-amber-300">
                      {formatCurrency(Number(hold.heldNetAmount || 0), hold.currency || currency)}
                    </td>
                    <td className="px-3 py-2 sm:px-4 text-gray-500 dark:text-gray-400">
                      <div>{String(hold.releaseCondition || 'MANUAL').replaceAll('_', ' ')}</div>
                      <div className="mt-1 text-xs">
                        {hold.nextReleaseAt ? `Next: ${new Date(hold.nextReleaseAt).toLocaleString()}` : 'Awaiting completion milestone'}
                      </div>
                    </td>
                    <td className="px-3 py-2 sm:px-4">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                          hold.status === 'FROZEN'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'
                            : hold.status === 'PARTIALLY_RELEASED'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200'
                        }`}
                      >
                        <span className="inline-flex items-center" aria-hidden="true">
                          <AruIconGlyph
                            def={
                              hold.status === 'FROZEN'
                                ? frozenFundsIconDef
                                : hold.status === 'PARTIALLY_RELEASED'
                                  ? customMadeIconDef
                                  : heldFundsIconDef
                            }
                            size={15}
                            active={hold.status === 'PARTIALLY_RELEASED'}
                          />
                        </span>
                        {String(hold.status || 'HELD').replaceAll('_', ' ')}
                      </span>
                      {hold.frozenReason ? (
                        <div className="mt-1 text-xs text-rose-600 dark:text-rose-300">{hold.frozenReason}</div>
                      ) : null}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          </div>
        </> : <FinanceEmpty
          busy={store.loading || heldResource.loading}
          failed={Boolean(store.error || heldResource.error)}
          label="held funds"
          empty="No held funds right now."
          retry={store.error ? store.refetch : heldResource.refetch}
        />}
      </section>

      <section aria-labelledby="incomingResource-heading" className="overflow-hidden rounded-2xl wiez-card-base wiez-shade-10">
        <div className="border-b border-gray-100 px-3 py-2 sm:px-4 dark:border-gray-800">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold" id="incomingResource-heading">Incoming Transactions</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Credits released into your brand wallet after shipment, delivery, or custom-order milestones.
              </p>
            </div>
            {incomingResource.data !== undefined && <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-200">
              <span className="inline-flex items-center" aria-hidden="true">
                <AruIconGlyph def={incomingCreditsIconDef} size={15} active />
              </span>
              {incomingTransactions.length} credit{incomingTransactions.length === 1 ? '' : 's'} shown
            </div>}
          </div>
        </div>
        {incomingResource.error && incomingTransactions.length > 0 ? <FinanceRetry label="incoming transactions" retry={incomingResource.refetch} /> : null}
        {incomingTransactions.length > 0 ? <div role="region" aria-label="Incoming Transactions list" tabIndex={0} className="max-h-[min(22rem,55dvh)] overflow-auto overscroll-contain">

          <table className="w-full min-w-[620px] text-left text-sm sm:min-w-[700px] lg:min-w-[760px]">
            <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 sm:px-4 font-medium">Transaction</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Counterparty</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Date</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Gross</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Commission</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Net</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {incomingTransactions.map((transaction) => {
                  const stage = String(transaction.stage || 'RELEASE').toUpperCase();
                  return (
                    <tr
                      key={transaction.id}
                      tabIndex={0}
                      role="button"
                      onClick={() => setSelectedTransaction(transaction)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setSelectedTransaction(transaction);
                        }
                      }}
                      className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-3 py-2 sm:px-4">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {formatFinanceReferenceText(transaction.title || transaction.description, transaction) || 'Incoming transaction'}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${getReferenceTone(
                              transaction.referenceType,
                            )}`}
                          >
                            {formatReferenceLabel(transaction.referenceType)}
                          </span>
                          {formatReferenceCode(transaction.referenceId, transaction.referenceType) ? (
                            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400 dark:text-gray-500">
                              {formatReferenceCode(transaction.referenceId, transaction.referenceType)}
                            </span>
                          ) : null}
                        </div>
                        {transaction.description && transaction.description !== transaction.title ? (
                          <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            {formatFinanceReferenceText(transaction.description, transaction)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 sm:px-4 text-gray-500 dark:text-gray-400">
                        {transaction.counterparty || 'Buyer'}
                      </td>
                      <td className="px-3 py-2 sm:px-4 text-gray-500 dark:text-gray-400">
                        {new Date(transaction.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 sm:px-4 font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatCurrency(
                          Number(transaction.grossAmount ?? transaction.amount ?? 0),
                          transaction.currency || currency,
                        )}
                      </td>
                      <td className="px-3 py-2 sm:px-4 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {formatCurrency(
                          Number(transaction.commissionAmount ?? 0),
                          transaction.currency || currency,
                        )}
                      </td>
                      <td className="px-3 py-2 sm:px-4 font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatCurrency(
                          Number(transaction.netAmount ?? transaction.amount ?? 0),
                          transaction.currency || currency,
                        )}
                      </td>
                      <td className="px-3 py-2 sm:px-4">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                            INCOMING_STAGE_THEME[stage] ||
                            'bg-slate-100 text-slate-800 dark:bg-slate-500/10 dark:text-slate-200'
                          }`}
                        >
                          <span aria-hidden="true">{INCOMING_STAGE_EMOJI[stage] || '💸'}</span>
                          {stage.replaceAll('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div> : <FinanceEmpty
          busy={store.loading || incomingResource.loading}
          failed={Boolean(store.error || incomingResource.error)}
          label="incoming transactions"
          empty="No incoming transactions recorded yet."
          retry={store.error ? store.refetch : incomingResource.refetch}
        />}
      </section>

      <section aria-labelledby="payoutsResource-heading" className="overflow-hidden rounded-2xl wiez-card-base wiez-shade-10">
        <div className="border-b border-gray-100 px-3 py-2 sm:px-4 dark:border-gray-800">
          <h2 className="text-sm font-semibold" id="payoutsResource-heading">Payout History</h2>
        </div>
        {payoutsResource.error && payouts.length > 0 ? <FinanceRetry label="payout history" retry={payoutsResource.refetch} /> : null}
        {payouts.length > 0 ? <div role="region" aria-label="Payout History list" tabIndex={0} className="max-h-[min(22rem,55dvh)] overflow-auto overscroll-contain">

          <table className="w-full min-w-[560px] text-left text-sm sm:min-w-[620px] lg:min-w-[680px]">
            <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 sm:px-4 font-medium">Reference</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Date</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Amount</th>
                <th className="px-3 py-2 sm:px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {payouts.map((payout) => (
                  <tr key={payout.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/40">
                    <td className="px-3 py-2 sm:px-4 font-medium text-gray-900 dark:text-white">
                      {payout.reference || `#${String(payout.id).slice(0, 8)}`}
                    </td>
                    <td className="px-3 py-2 sm:px-4 text-gray-500 dark:text-gray-400">
                      {new Date(payout.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2 sm:px-4 font-bold tabular-nums text-gray-900 dark:text-white">
                      {formatCurrency(Number(payout.amount || 0))}
                    </td>
                    <td className="px-3 py-2 sm:px-4">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                          STATUS_THEME[payout.status] ||
                          'bg-slate-100 text-slate-800 dark:bg-slate-500/10 dark:text-slate-200'
                        }`}
                      >
                        <span aria-hidden="true">{STATUS_EMOJI[payout.status] || '📄'}</span>
                        {String(payout.status || 'UNKNOWN').replaceAll('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div> : <FinanceEmpty
          busy={store.loading || payoutsResource.loading}
          failed={Boolean(store.error || payoutsResource.error)}
          label="payout history"
          empty="No payout history found."
          retry={store.error ? store.refetch : payoutsResource.refetch}
        />}
      </section>

      <Modal
        open={Boolean(selectedHeldFund)}
        onClose={() => {
          setSelectedHeldFund(null);
          setSelectedHeldStandardOrder(null);
          setSelectedHeldCustomOrder(null);
          setHeldDetailError(null);
          setHeldDetailLoading(false);
        }}
        title="Order finance breakdown"
        size="lg"
      >
        {selectedHeldFund ? (
          <div className="space-y-5">
            <div className="rounded-2xl wiez-card-base wiez-shade-10 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                      {formatHoldTypeLabel(selectedHeldFund.holdType)}
                    </span>
                    {formatReferenceCode(selectedHeldFund.referenceId, selectedHeldFund.holdType) ? (
                      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400 dark:text-gray-500">
                        {formatReferenceCode(selectedHeldFund.referenceId, selectedHeldFund.holdType)}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">{selectedHeldFund.title}</h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {selectedHeldFund.counterparty || 'Buyer'}
                    {selectedHeldFund.nextReleaseAt
                      ? ` • Next release ${new Date(selectedHeldFund.nextReleaseAt).toLocaleString()}`
                      : ' • Waiting for milestone completion'}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                    selectedHeldFund.status === 'FROZEN'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'
                      : selectedHeldFund.status === 'PARTIALLY_RELEASED'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200'
                  }`}
                >
                  {String(selectedHeldFund.status || 'HELD').replaceAll('_', ' ')}
                </span>
              </div>
            </div>

            {heldDetailLoading ? (
              <div className="rounded-2xl border border-gray-200/80 bg-gray-50/80 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-center py-10">
                  <MuseLoader size={34} />
                </div>
              </div>
            ) : null}

            {heldDetailError ? (
              <div className="rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                {heldDetailError}
              </div>
            ) : null}

            {heldBreakdown && !heldDetailLoading ? (
              <>
                <FinanceReceiptList
                  title="Order receipt"
                  subtitle="Presented as a checkout-style list so the customer-facing amount path is obvious at a glance."
                  rows={heldOrderFinanceRows}
                />
                <FinanceReceiptList
                  title="Escrow allocation"
                  subtitle="This shows how the captured order value is split between ARU commission, brand release, and the remaining held amount."
                  rows={heldEscrowAllocationRows}
                  footerNote="Gross tracked in escrow = platform commission + released net + still held net."
                />
              </>
            ) : null}

            {heldBreakdown?.holdType === 'CUSTOM_ORDER' && !heldDetailLoading ? (
              <section className="rounded-2xl wiez-card-base wiez-shade-10 p-5">
                <h4 className="text-sm font-bold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
                  Release split
                </h4>
                <div className="mt-3 rounded-xl border border-violet-200/80 bg-violet-50/80 px-3 py-3 text-sm text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
                  This split uses recorded ledger allocations: acceptance tranche released to the brand and final tranche still held in escrow.
                </div>
                <div className="mt-4">
                  <FinanceReceiptList rows={heldCustomReleaseRows} compact />
                </div>
              </section>
            ) : null}

            {heldBreakdown?.holdType === 'STANDARD_ORDER' && !heldDetailLoading ? (
              <section className="rounded-2xl wiez-card-base wiez-shade-10 p-5">
                <h4 className="text-sm font-bold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
                  Standard-order release schedule
                </h4>
                {(selectedHeldStandardOrder?.financeBreakdown?.releaseSchedule ?? []).length === 0 ? (
                  <div className="mt-3 text-sm text-gray-500 dark:text-gray-400">
                    No release schedule was returned for this order.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {(selectedHeldStandardOrder?.financeBreakdown?.releaseSchedule ?? []).map((item: any, index: number) => (
                      <div key={`${item?.stage || 'stage'}-${index}`} className="rounded-xl border border-gray-200/80 px-3 py-3 dark:border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-gray-900 dark:text-white">
                            {String(item?.stage || 'RELEASE').replaceAll('_', ' ')}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {item?.releasedAt
                              ? `Released ${new Date(item.releasedAt).toLocaleString()}`
                              : item?.eligibleAt
                                ? `Eligible ${new Date(item.eligibleAt).toLocaleString()}`
                                : 'Awaiting milestone'}
                          </div>
                        </div>
                        <div className="mt-2 grid gap-2 text-xs text-gray-600 dark:text-gray-300 sm:grid-cols-3">
                          <div>
                            Gross: {formatCurrency(Number(item?.grossAmount || 0), selectedHeldFund.currency || currency)}
                          </div>
                          <div>
                            Commission: {formatCurrency(Number(item?.commissionAmount || 0), selectedHeldFund.currency || currency)}
                          </div>
                          <div>
                            Net: {formatCurrency(Number(item?.netAmount || 0), selectedHeldFund.currency || currency)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(selectedTransaction)}
        onClose={() => setSelectedTransaction(null)}
        title="Seller receipt status"
        size="lg"
      >
        {selectedTransaction ? (
          <div className="space-y-6">
            <div className="rounded-2xl wiez-card-base wiez-shade-10 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${getReferenceTone(
                        selectedTransaction.referenceType,
                      )}`}
                    >
                      {formatReferenceLabel(selectedTransaction.referenceType)}
                    </span>
                    {formatReferenceCode(selectedTransaction.referenceId, selectedTransaction.referenceType) ? (
                      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400 dark:text-gray-500">
                        {formatReferenceCode(selectedTransaction.referenceId, selectedTransaction.referenceType)}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">
                    {formatFinanceReferenceText(selectedTransaction.title || selectedTransaction.description, selectedTransaction) || 'Incoming transaction'}
                  </h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {selectedTransaction.counterparty || 'Buyer'} •{' '}
                    {new Date(selectedTransaction.createdAt).toLocaleString()}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                    INCOMING_STAGE_THEME[String(selectedTransaction.stage || 'RELEASE').toUpperCase()] ||
                    'bg-slate-100 text-slate-800 dark:bg-slate-500/10 dark:text-slate-200'
                  }`}
                >
                  {formatIncomingStageLabel(selectedTransaction.stage)}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <FinanceReceiptMetric
                  label="Gross"
                  value={formatCurrency(
                    Number(selectedTransaction.grossAmount ?? selectedTransaction.amount ?? 0),
                    selectedTransaction.currency || currency,
                  )}
                />
                <FinanceReceiptMetric
                  label="Commission"
                  value={formatCurrency(
                    Number(selectedTransaction.commissionAmount ?? 0),
                    selectedTransaction.currency || currency,
                  )}
                />
                <FinanceReceiptMetric
                  label="Net credited"
                  value={`+${formatCurrency(
                    Number(selectedTransaction.netAmount ?? selectedTransaction.amount ?? 0),
                    selectedTransaction.currency || currency,
                  )}`}
                  tone="text-emerald-600 dark:text-emerald-300"
                />
              </div>
            </div>

            <section className="rounded-2xl wiez-card-base wiez-shade-10 p-5">
              <h4 className="text-sm font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">
                Receipt Flow
              </h4>
              <div className="mt-4 space-y-3">
                {buildSellerReceiptStates(selectedTransaction).map((item, index) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 rounded-2xl border border-gray-200/70 bg-gray-50/80 px-4 py-4 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {index + 1}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-gray-900 dark:text-white">
                        {item.label}
                      </div>
                      <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}
      </Modal>

      <PayoutConfirmDialog
        open={Boolean(payoutChallenge)}
        brandId={brandId ?? ''}
        challenge={payoutChallenge}
        onCancel={() => setPayoutChallenge(null)}
        onConfirmed={() => {
          setPayoutChallenge(null);
          void refetchFinance();
        }}
        onResend={async () => {
          if (!brandId) return null;
          try {
            return await brandApi.requestPayout(brandId, availableBalance);
          } catch (error: any) {
            toast.error(
              error?.response?.data?.message || 'Could not send a new code.',
            );
            return null;
          }
        }}
      />
    </div>
  );
};

const FinanceInfoButton = ({ label, controls, open, onToggle }: {
  label: string;
  controls: string;
  open: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    aria-label={label}
    aria-expanded={open}
    aria-controls={controls}
    onClick={onToggle}
    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-base leading-none text-[color:var(--wiez-action-brand)] focus-visible:outline focus-visible:outline-2"
  ><span aria-hidden="true">ⓘ</span></button>
);

const FinanceRetry = ({ label, retry }: { label: string; retry: () => Promise<void> }) => (
  <div role="status" className="flex flex-wrap items-center gap-x-2 px-3 text-xs text-theme-secondary">
    <span>Could not load {label}.</span>
    <button type="button" className="min-h-11 font-semibold underline" onClick={() => void retry()}>
      Retry {label}
    </button>
  </div>
);

const FinanceEmpty = ({ busy, failed, label, empty, retry }: {
  busy: boolean;
  failed: boolean;
  label: string;
  empty: string;
  retry: () => Promise<void>;
}) => failed ? <FinanceRetry label={label} retry={retry} /> : (
  <p role={busy ? 'status' : undefined} className="mx-3 mb-3 mt-2 flex min-h-10 items-center rounded-xl bg-gray-100 px-3 py-2 text-sm text-theme-secondary dark:bg-zinc-900">
    {busy ? `Loading ${label}…` : empty}
  </p>
);

const FinanceReceiptMetric: React.FC<{
  label: string;
  value: string;
  tone?: string;
}> = ({ label, value, tone = 'text-gray-900 dark:text-white' }) => (
  <div className="chip-inset px-4 py-3">
    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400 dark:text-gray-500">
      {label}
    </div>
    <div className={`mt-1 text-lg font-bold ${tone}`}>{value}</div>
  </div>
);

const FinanceReceiptList: React.FC<{
  title?: string;
  subtitle?: string;
  rows: FinanceReceiptRow[];
  footerNote?: string;
  compact?: boolean;
}> = ({ title, subtitle, rows, footerNote, compact = false }) => {
  if (!rows.length) return null;

  return (
    <section
      className={`wiez-card-base wiez-shade-10 rounded-2xl ${
        compact ? 'p-4' : 'p-5'
      } dark:border-white/10 dark:bg-white/[0.03]`}
    >
      {title ? (
        <div className="mb-4">
          <h4 className="text-sm font-bold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            {title}
          </h4>
          {subtitle ? (
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
          ) : null}
        </div>
      ) : null}

      <div className="wiez-card-base wiez-shade-1 rounded-2xl px-4">
        {rows.map((row, index) => (
          <div
            key={`${row.label}-${index}`}
            className={`flex items-center justify-between gap-4 py-3 ${
              index === rows.length - 1 ? '' : 'border-b border-dashed border-gray-200 dark:border-white/10'
            }`}
          >
            <span
              className={`text-sm ${
                row.emphasized
                  ? 'font-semibold text-gray-900 dark:text-white'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              {row.label}
            </span>
            <span className={`text-right text-sm font-semibold ${row.tone || 'text-gray-900 dark:text-white'}`}>
              {row.value}
            </span>
          </div>
        ))}
      </div>

      {footerNote ? (
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{footerNote}</p>
      ) : null}
    </section>
  );
};

export default FinancePage;
