import { AdminPaymentEvidenceFields } from './AdminPaymentEvidenceFields';
import QueueRefundAttention from '@/components/custom-orders/QueueRefundAttention';
import SubscriptionCompensations from '@/components/custom-orders/SubscriptionCompensations';
import { QueueFacts } from '@/components/custom-orders/CustomOrderQueue';
import { QueuePriceDisclosure } from '@/components/custom-orders/QueueCheckoutDisclosure';
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import Modal from '@/components/ui/Modal';
import { adminFinanceApi, adminOrdersApi } from '@/api/AdminApi';
import { customOrdersAdminApi, type CustomOrderDetail } from '@/api/CustomOrderApi';
import { unwrapApiResponse } from '@/types/auth';
import type {
  AdminCommissionRule,
  AdminEscrowHold,
  AdminFinancialDocument,
  AdminFinanceOverview,
  AdminFinancePaymentAttempt,
  AdminFinancePaymentDetail,
  AdminFinanceTransaction,
  AdminPaymentSettlementDetail,
  AdminReconciliationItem,
  AdminReconciliationPage,
  AdminReconciliationRun,
  AdminStalePaymentReconcileResult,
  AdminStandardOrderDetail,
} from '@/types/admin';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { formatPaymentMinor, readPaymentBreakdown } from '@/pages/checkout/paymentAmounts';
import { describeReconciliationCoverage } from './reconciliationCoverage';
import ProviderFeeEvidencePreview from './ProviderFeeEvidencePreview';
import StandardDeliveryPilot from './StandardDeliveryPilot';

type FinanceTab =
  | 'overview'
  | 'payments'
  | 'escrow'
  | 'transactions'
  | 'commission'
  | 'reconciliation'
  | 'documents';

type CommissionDraft = {
  name: string;
  scope: 'PLATFORM' | 'BRAND';
  brandId: string;
  currency: string;
  ratePercent: string;
  minFeeAmount: string;
  maxFeeAmount: string;
  isDefault: boolean;
  isActive: boolean;
};

type OrderDetailKind = 'STANDARD' | 'CUSTOM';

const FINANCE_TABS: Array<{ key: FinanceTab; label: string }> = [
  { key: 'overview', label: '📒 Overview' },
  { key: 'payments', label: '💳 Payments' },
  { key: 'escrow', label: '🔒 Escrow' },
  { key: 'transactions', label: '📚 Transactions' },
  { key: 'commission', label: '🧮 Commission' },
  { key: 'reconciliation', label: '🧾 Reconciliation' },
  { key: 'documents', label: '📄 Documents' },
];

const SELECTS = {
  paymentStatus: [
    { value: '', label: 'All statuses' },
    { value: 'PAID', label: 'Paid' },
    { value: 'PENDING', label: 'Pending' },
    { value: 'REQUIRES_ACTION', label: 'Requires action' },
    { value: 'PROCESSING', label: 'Processing' },
    { value: 'FAILED', label: 'Failed' },
    { value: 'CANCELLED', label: 'Cancelled' },
    { value: 'EXPIRED', label: 'Expired' },
  ],
  paymentGateway: [
    { value: '', label: 'All gateways' },
    { value: 'PAYSTACK', label: 'Paystack' },
    { value: 'FLUTTERWAVE', label: 'Flutterwave' },
    { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  ],
  paymentSubject: [
    { value: '', label: 'All subjects' },
    { value: 'STANDARD_ORDER', label: 'Standard orders' },
    { value: 'CUSTOM_ORDER', label: 'Custom orders' },
  ],
  escrowStatus: [
    { value: '', label: 'Open holds' },
    { value: 'HELD', label: 'Held' },
    { value: 'PARTIALLY_RELEASED', label: 'Partially released' },
    { value: 'FROZEN', label: 'Frozen' },
  ],
  transactionType: [
    { value: '', label: 'All types' },
    { value: 'PAYMENT_RECEIVED', label: 'Payment received' },
    { value: 'ESCROW_RELEASE', label: 'Escrow release' },
    { value: 'PAYOUT_DISBURSED', label: 'Payout disbursed' },
    { value: 'REFUND_ISSUED', label: 'Refund issued' },
    { value: 'REVERSAL', label: 'Reversal' },
  ],
  transactionReference: [
    { value: '', label: 'All references' },
    { value: 'Order', label: 'Standard orders' },
    { value: 'CustomOrder', label: 'Custom orders' },
    { value: 'Payout', label: 'Payouts' },
  ],
  documentType: [
    { value: '', label: 'All documents' },
    { value: 'BUYER_RECEIPT', label: 'Buyer receipts' },
    { value: 'BRAND_SETTLEMENT_STATEMENT', label: 'Brand settlement statements' },
    { value: 'PLATFORM_COMMISSION_INVOICE', label: 'Commission invoices' },
    { value: 'CREDIT_NOTE', label: 'Credit notes' },
  ],
  reconciliationStatus: [
    { value: '', label: 'All items' },
    { value: 'DISCREPANCY', label: 'Discrepancies' },
    { value: 'UNMATCHED_INTERNAL', label: 'Unmatched internal' },
    { value: 'MATCHED', label: 'Matched' },
    { value: 'RESOLVED', label: 'Resolved' },
  ],
  commissionScope: [
    { value: 'PLATFORM', label: 'Platform default' },
    { value: 'BRAND', label: 'Brand specific' },
  ],
};

const THEMES: Record<string, Record<string, string>> = {
  payment: {
    PAID: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    PENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    REQUIRES_ACTION: 'bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
    PROCESSING: 'bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
    FAILED: 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    CANCELLED: 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300',
    EXPIRED: 'bg-orange-100 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300',
  },
  escrow: {
    HELD: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    PARTIALLY_RELEASED: 'bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
    FROZEN: 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    RELEASED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  run: {
    RUNNING: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    COMPLETED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    FAILED: 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  },
  reconciliation: {
    DISCREPANCY: 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    UNMATCHED_INTERNAL: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    MATCHED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    RESOLVED: 'bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  },
  document: {
    GENERATED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    VOIDED: 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  },
};

const emptyCommissionDraft = (): CommissionDraft => ({
  name: '',
  scope: 'PLATFORM',
  brandId: '',
  currency: 'NGN',
  ratePercent: '',
  minFeeAmount: '',
  maxFeeAmount: '',
  isDefault: false,
  isActive: true,
});

type TransactionGroup = {
  key: string;
  referenceType: string | null;
  referenceId: string | null;
  title: string;
  brandName: string | null;
  buyerName: string | null;
  currency: string;
  gross: number;
  latestAt: string;
  typeCounts: Record<string, number>;
  items: AdminFinanceTransaction[];
};

const LEDGER_TYPE_STYLES: Record<string, string> = {
  PAYMENT_RECEIVED:
    'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-300',
  ESCROW_RELEASE:
    'bg-sky-500/10 text-sky-700 ring-sky-500/20 dark:text-sky-300',
  PAYOUT_DISBURSED:
    'bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:text-violet-300',
  REFUND_ISSUED:
    'bg-amber-500/10 text-amber-700 ring-amber-500/20 dark:text-amber-300',
  REVERSAL:
    'bg-rose-500/10 text-rose-700 ring-rose-500/20 dark:text-rose-300',
};

const ledgerTypeStyle = (type?: string | null) =>
  LEDGER_TYPE_STYLES[String(type ?? '')] ??
  'bg-slate-500/10 text-slate-700 ring-slate-500/20 dark:text-slate-300';

const LedgerTypeChip: React.FC<{ type: string; count?: number }> = ({ type, count }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${ledgerTypeStyle(type)}`}
  >
    {prettify(type)}
    {count && count > 1 ? <span className="opacity-70">×{count}</span> : null}
  </span>
);

const relativeTime = (value?: string | null) => {
  if (!value) return '—';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '—';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
};

const prettify = (value?: string | null) => String(value || 'UNKNOWN').replaceAll('_', ' ');
const compactId = (value?: string | null) => (value ? `#${String(value).slice(0, 8).toUpperCase()}` : '—');
const formatDate = (value?: string | null) => (value ? new Date(value).toLocaleString() : '—');
const jsonPreview = (value: unknown) => (value == null ? '—' : JSON.stringify(value, null, 2));
const amountOf = (value: number | string | null | undefined, currency = 'NGN') => {
  if (value == null || (typeof value === 'string' && !value.trim()) || !Number.isFinite(Number(value))) return '—';
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value)); }
  catch { return '—'; }
};

const parseOptionalNumber = (value: string) => {
  const trimmed = value.trim();
  return trimmed ? Number(trimmed) : undefined;
};

const toneFor = (value: string | null | undefined, kind: keyof typeof THEMES) =>
  THEMES[kind][String(value || '').trim().toUpperCase()] ||
  'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300';

const orderStatusTone = (value?: string | null) => {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'DELIVERED' || normalized === 'COMPLETED') {
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  }
  if (normalized === 'SHIPPED' || normalized === 'IN_TRANSIT') {
    return 'bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300';
  }
  if (
    normalized === 'PROCESSING' ||
    normalized === 'PENDING' ||
    normalized === 'IN_PRODUCTION' ||
    normalized === 'READY_FOR_DISPATCH'
  ) {
    return 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  }
  if (
    normalized === 'FAILED' ||
    normalized === 'CANCELLED' ||
    normalized === 'RETURNED' ||
    normalized === 'REFUND_IN_PROGRESS' ||
    normalized === 'DISPUTED'
  ) {
    return 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300';
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300';
};

const AdminFinancePage: React.FC = () => {
  const navigate = useNavigate();
  const { reference: routePaymentReference } = useParams<{ reference?: string }>();
  const { hasPermission, isSuperAdmin } = useAdminPermissions();
  const canProcess = hasPermission('PAYOUTS_PROCESS');
  const mountedRef = useRef(true);
  const requestRef = useRef<Record<string, number>>({});
  const orderDetailRequestRef = useRef(0);

  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [overview, setOverview] = useState<AdminFinanceOverview | null>(null);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [overviewLoadedAt, setOverviewLoadedAt] = useState<Date | null>(null);
  const [repairConfirmation, setRepairConfirmation] = useState(false);
  const [reconciliationDecision, setReconciliationDecision] = useState<{ item: AdminReconciliationItem; action: 'release' | 'resolve' } | null>(null);
  const [reconciliationNote, setReconciliationNote] = useState('');
  const maintenanceLock = useRef(false);
  const [payments, setPayments] = useState<AdminFinancePaymentAttempt[]>([]);
  const [escrowHolds, setEscrowHolds] = useState<AdminEscrowHold[]>([]);
  const [transactions, setTransactions] = useState<AdminFinanceTransaction[]>([]);
  const [commissionRules, setCommissionRules] = useState<AdminCommissionRule[]>([]);
  const [reconciliationRuns, setReconciliationRuns] = useState<AdminReconciliationRun[]>([]);
  const [reconciliationItems, setReconciliationItems] = useState<AdminReconciliationItem[]>([]);
  const [reconciliationItemsCursor, setReconciliationItemsCursor] = useState<string | null>(null);
  const [documents, setDocuments] = useState<AdminFinancialDocument[]>([]);
  const [paymentDetail, setPaymentDetail] = useState<AdminFinancePaymentDetail | null>(null);
  const [orderDetailKind, setOrderDetailKind] = useState<OrderDetailKind | null>(null);
  const [standardOrderDetail, setStandardOrderDetail] = useState<AdminStandardOrderDetail | null>(null);
  const [customOrderDetail, setCustomOrderDetail] = useState<CustomOrderDetail | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<AdminFinancialDocument | null>(null);
  const [selectedTransactionGroup, setSelectedTransactionGroup] = useState<TransactionGroup | null>(null);
  const [editingRule, setEditingRule] = useState<AdminCommissionRule | null>(null);
  const [commissionDraft, setCommissionDraft] = useState<CommissionDraft>(emptyCommissionDraft);
  const [commissionModalOpen, setCommissionModalOpen] = useState(false);

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [escrowLoading, setEscrowLoading] = useState(false);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [commissionLoading, setCommissionLoading] = useState(false);
  const [reconciliationLoading, setReconciliationLoading] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [paymentDetailLoading, setPaymentDetailLoading] = useState(false);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState<string | null>(null);
  const [documentDetailLoading, setDocumentDetailLoading] = useState(false);
  const [commissionSubmitting, setCommissionSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [staleReconcileResult, setStaleReconcileResult] =
    useState<AdminStalePaymentReconcileResult | null>(null);

  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [paymentGatewayFilter, setPaymentGatewayFilter] = useState('');
  const [paymentSubjectFilter, setPaymentSubjectFilter] = useState('');
  const [paymentQuery, setPaymentQuery] = useState('');
  const deferredPaymentQuery = useDeferredValue(paymentQuery);
  const [escrowStatusFilter, setEscrowStatusFilter] = useState('');
  const [transactionTypeFilter, setTransactionTypeFilter] = useState('');
  const [transactionReferenceFilter, setTransactionReferenceFilter] = useState('');
  const [transactionDateFrom, setTransactionDateFrom] = useState('');
  const [transactionDateTo, setTransactionDateTo] = useState('');
  const [documentTypeFilter, setDocumentTypeFilter] = useState('');
  const [reconciliationStatusFilter, setReconciliationStatusFilter] = useState('');

  const nextRequest = useCallback((key: string) => {
    const next = (requestRef.current[key] ?? 0) + 1;
    requestRef.current[key] = next;
    return next;
  }, []);

  const isLatest = useCallback(
    (key: string, requestId: number) => mountedRef.current && requestRef.current[key] === requestId,
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    const requestId = nextRequest('overview');
    setOverviewLoading(true);
    try {
      const response = await adminFinanceApi.getOverview();
      const data = unwrapApiResponse<AdminFinanceOverview>(response.data as any);
      if (!isLatest('overview', requestId)) return;
      if (!data || typeof data !== 'object') throw new Error('Finance overview unavailable');
      setOverview(data);
      setOverviewFailed(false);
      setOverviewLoadedAt(new Date());
    } catch {
      if (isLatest('overview', requestId)) setOverviewFailed(true);
    } finally {
      if (isLatest('overview', requestId)) setOverviewLoading(false);
    }
  }, [isLatest, nextRequest]);

  const loadPayments = useCallback(async () => {
    const requestId = nextRequest('payments');
    setPaymentsLoading(true);
    try {
      const response = await adminFinanceApi.listPayments({
        take: '50',
        ...(paymentStatusFilter ? { status: paymentStatusFilter } : {}),
        ...(paymentGatewayFilter ? { gateway: paymentGatewayFilter } : {}),
        ...(paymentSubjectFilter ? { subjectType: paymentSubjectFilter } : {}),
        ...(deferredPaymentQuery.trim() ? { q: deferredPaymentQuery.trim() } : {}),
      });
      const data = unwrapApiResponse<{ items: AdminFinancePaymentAttempt[] }>(response.data as any);
      if (!isLatest('payments', requestId)) return;
      setPayments(Array.isArray(data.items) ? data.items : []);
    } catch (error: any) {
      if (isLatest('payments', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load payment attempts');
      }
    } finally {
      if (isLatest('payments', requestId)) setPaymentsLoading(false);
    }
  }, [
    isLatest,
    nextRequest,
    paymentGatewayFilter,
    deferredPaymentQuery,
    paymentStatusFilter,
    paymentSubjectFilter,
  ]);

  const loadEscrow = useCallback(async () => {
    const requestId = nextRequest('escrow');
    setEscrowLoading(true);
    try {
      const response = await adminFinanceApi.listEscrowHolds({
        take: '60',
        ...(escrowStatusFilter ? { status: escrowStatusFilter } : {}),
      });
      const data = unwrapApiResponse<{ items: AdminEscrowHold[] }>(response.data as any);
      if (!isLatest('escrow', requestId)) return;
      setEscrowHolds(Array.isArray(data.items) ? data.items : []);
    } catch (error: any) {
      if (isLatest('escrow', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load escrow holds');
      }
    } finally {
      if (isLatest('escrow', requestId)) setEscrowLoading(false);
    }
  }, [escrowStatusFilter, isLatest, nextRequest]);

  const loadTransactions = useCallback(async () => {
    const requestId = nextRequest('transactions');
    setTransactionsLoading(true);
    try {
      const response = await adminFinanceApi.listTransactions({
        take: '60',
        ...(transactionTypeFilter ? { type: transactionTypeFilter } : {}),
        ...(transactionReferenceFilter ? { referenceType: transactionReferenceFilter } : {}),
        ...(transactionDateFrom ? { dateFrom: transactionDateFrom } : {}),
        ...(transactionDateTo ? { dateTo: transactionDateTo } : {}),
      });
      const data = unwrapApiResponse<{ items: AdminFinanceTransaction[] }>(response.data as any);
      if (!isLatest('transactions', requestId)) return;
      setTransactions(Array.isArray(data.items) ? data.items : []);
    } catch (error: any) {
      if (isLatest('transactions', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load ledger transactions');
      }
    } finally {
      if (isLatest('transactions', requestId)) setTransactionsLoading(false);
    }
  }, [
    isLatest,
    nextRequest,
    transactionDateFrom,
    transactionDateTo,
    transactionReferenceFilter,
    transactionTypeFilter,
  ]);

  const loadCommissionRules = useCallback(async () => {
    const requestId = nextRequest('commission');
    setCommissionLoading(true);
    try {
      const response = await adminFinanceApi.listCommissionRules();
      const data = unwrapApiResponse<AdminCommissionRule[]>(response.data as any);
      if (!isLatest('commission', requestId)) return;
      setCommissionRules(Array.isArray(data) ? data : []);
    } catch (error: any) {
      if (isLatest('commission', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load commission rules');
      }
    } finally {
      if (isLatest('commission', requestId)) setCommissionLoading(false);
    }
  }, [isLatest, nextRequest]);

  const loadReconciliation = useCallback(async () => {
    const requestId = nextRequest('reconciliation');
    setReconciliationLoading(true);
    try {
      const [runsResponse, itemsResponse] = await Promise.all([
        adminFinanceApi.listReconciliationRuns({ take: '12' }),
        adminFinanceApi.listReconciliationItemsPage({
          take: '30',
          ...(reconciliationStatusFilter ? { status: reconciliationStatusFilter } : {}),
        }),
      ]);
      const runs = unwrapApiResponse<AdminReconciliationRun[]>(runsResponse.data as any);
      const itemsPage = unwrapApiResponse<AdminReconciliationPage<AdminReconciliationItem>>(itemsResponse.data as any);
      if (!isLatest('reconciliation', requestId)) return;
      setReconciliationRuns(Array.isArray(runs) ? runs : []);
      setReconciliationItems(Array.isArray(itemsPage?.items) ? itemsPage.items : []);
      setReconciliationItemsCursor(itemsPage?.nextCursor ?? null);
    } catch (error: any) {
      if (isLatest('reconciliation', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load reconciliation queue');
      }
    } finally {
      if (isLatest('reconciliation', requestId)) setReconciliationLoading(false);
    }
  }, [isLatest, nextRequest, reconciliationStatusFilter]);

  const loadDocuments = useCallback(async () => {
    const requestId = nextRequest('documents');
    setDocumentsLoading(true);
    try {
      const response = await adminFinanceApi.listDocuments({
        take: '40',
        ...(documentTypeFilter ? { type: documentTypeFilter } : {}),
      });
      const data = unwrapApiResponse<AdminFinancialDocument[]>(response.data as any);
      if (!isLatest('documents', requestId)) return;
      setDocuments(Array.isArray(data) ? data : []);
    } catch (error: any) {
      if (isLatest('documents', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load financial documents');
      }
    } finally {
      if (isLatest('documents', requestId)) setDocumentsLoading(false);
    }
  }, [documentTypeFilter, isLatest, nextRequest]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview();
      }
    }, 20_000);
    return () => window.clearInterval(interval);
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'payments') void loadPayments();
    if (activeTab === 'escrow') void loadEscrow();
    if (activeTab === 'transactions') void loadTransactions();
    if (activeTab === 'commission') void loadCommissionRules();
    if (activeTab === 'reconciliation') void loadReconciliation();
    if (activeTab === 'documents') void loadDocuments();
  }, [activeTab, loadCommissionRules, loadDocuments, loadEscrow, loadPayments, loadReconciliation, loadTransactions]);

  const closeOrderDetail = useCallback(() => {
    orderDetailRequestRef.current += 1;
    setOrderDetailKind(null);
    setStandardOrderDetail(null);
    setCustomOrderDetail(null);
    setOrderDetailLoading(false);
    setOrderDetailError(null);
  }, []);

  const openReference = useCallback(
    async (referenceType?: string | null, referenceId?: string | null) => {
      const normalized = String(referenceType || '').trim().toUpperCase();
      if (!referenceId) {
        toast.error('This finance record has no linked order reference.');
        return;
      }

      const nextKind: OrderDetailKind | null =
        normalized === 'CUSTOMORDER' || normalized === 'CUSTOM_ORDER'
          ? 'CUSTOM'
          : normalized === 'ORDER' || normalized === 'STANDARD_ORDER'
            ? 'STANDARD'
            : null;

      if (!nextKind) {
        toast.error('This finance record is linked, but the reference type is not routable in the admin app.');
        return;
      }

      const requestId = orderDetailRequestRef.current + 1;
      orderDetailRequestRef.current = requestId;

      setOrderDetailKind(nextKind);
      setStandardOrderDetail(null);
      setCustomOrderDetail(null);
      setOrderDetailError(null);
      setOrderDetailLoading(true);

      try {
        if (nextKind === 'CUSTOM') {
          const detail = await customOrdersAdminApi.getById(referenceId);
          if (!mountedRef.current || orderDetailRequestRef.current !== requestId) return;
          setCustomOrderDetail(detail);
        } else {
          const response = await adminOrdersApi.getById(referenceId);
          const detail = unwrapApiResponse<AdminStandardOrderDetail>(response.data as any);
          if (!mountedRef.current || orderDetailRequestRef.current !== requestId) return;
          setStandardOrderDetail(detail);
        }
      } catch (error: any) {
        if (!mountedRef.current || orderDetailRequestRef.current !== requestId) return;
        setOrderDetailError(error?.response?.data?.message || 'Unable to load the linked order right now.');
      } finally {
        if (mountedRef.current && orderDetailRequestRef.current === requestId) {
          setOrderDetailLoading(false);
        }
      }
    },
    [],
  );

  const refreshCurrentTab = useCallback(() => {
    void loadOverview();
    if (activeTab === 'payments') void loadPayments();
    if (activeTab === 'escrow') void loadEscrow();
    if (activeTab === 'transactions') void loadTransactions();
    if (activeTab === 'commission') void loadCommissionRules();
    if (activeTab === 'reconciliation') void loadReconciliation();
    if (activeTab === 'documents') void loadDocuments();
  }, [activeTab, loadCommissionRules, loadDocuments, loadEscrow, loadOverview, loadPayments, loadReconciliation, loadTransactions]);

  const openPaymentDetail = useCallback(async (reference: string) => {
    setPaymentDetail(null);
    setPaymentDetailLoading(true);
    try {
      const response = await adminFinanceApi.getPayment(reference);
      const detail = unwrapApiResponse<AdminFinancePaymentDetail>(response.data as any);
      setPaymentDetail(detail);
      return detail;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to load payment detail');
      return null;
    } finally {
      setPaymentDetailLoading(false);
    }
  }, []);

  const closePaymentDetail = useCallback(() => {
    setPaymentDetail(null);
    setPaymentDetailLoading(false);
    if (routePaymentReference) {
      navigate('/admin/finance', { replace: true });
    }
  }, [navigate, routePaymentReference]);

  useEffect(() => {
    if (!routePaymentReference) {
      setPaymentDetail(null);
      setPaymentDetailLoading(false);
      return;
    }

    let cancelled = false;

    const run = async () => {
      const nextDetail = await openPaymentDetail(routePaymentReference);
      if (!nextDetail && !cancelled) {
        navigate('/admin/finance', { replace: true });
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [navigate, openPaymentDetail, routePaymentReference]);

  const openDocumentDetail = useCallback(async (id: string) => {
    setSelectedDocument(null);
    setDocumentDetailLoading(true);
    try {
      const response = await adminFinanceApi.getDocument(id);
      setSelectedDocument(unwrapApiResponse<AdminFinancialDocument>(response.data as any));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to load document detail');
    } finally {
      setDocumentDetailLoading(false);
    }
  }, []);

  const handleEscrowAction = useCallback(
    async (hold: AdminEscrowHold, action: 'release' | 'freeze' | 'unfreeze') => {
      setBusyKey(`${action}:${hold.id}`);
      try {
        if (action === 'release') {
          const note = window.prompt('Optional release note', '') || '';
          await adminFinanceApi.releaseEscrowHold(hold.id, {
            holdType: hold.holdType === 'CUSTOM_ORDER' ? 'CUSTOM_ORDER' : 'STANDARD_ORDER',
            note: note.trim() || undefined,
          });
          toast.success('Escrow hold released');
        }
        if (action === 'freeze') {
          const reason = window.prompt('Freeze reason');
          if (!reason || !reason.trim()) {
            toast.error('Freeze reason is required');
            return;
          }
          await adminFinanceApi.freezeEscrowHold(hold.id, reason.trim());
          toast.success('Escrow hold frozen');
        }
        if (action === 'unfreeze') {
          await adminFinanceApi.unfreezeEscrowHold(hold.id);
          toast.success('Escrow hold unfrozen');
        }
        void loadEscrow();
        void loadOverview();
      } catch (error: any) {
        toast.error(error?.response?.data?.message || 'Escrow action failed');
      } finally {
        setBusyKey(null);
      }
    },
    [loadEscrow, loadOverview],
  );

  const handleRunReconciliation = useCallback(
    async (scope: 'PAYMENTS' | 'PAYOUTS' | 'LEDGER_INTEGRITY') => {
      setBusyKey(`run:${scope}`);
      try {
        await adminFinanceApi.createReconciliationRun({ scope });
        toast.success(`${prettify(scope)} reconciliation started`);
        void loadReconciliation();
        void loadOverview();
      } catch (error: any) {
        toast.error(error?.response?.data?.message || 'Unable to start reconciliation run');
      } finally {
        setBusyKey(null);
      }
    },
    [loadOverview, loadReconciliation],
  );

  const handleReconcileStalePayments = useCallback(async () => {
    setBusyKey('payments:reconcile-stale');
    try {
      const response = await adminFinanceApi.reconcileStalePayments();
      const data = unwrapApiResponse<AdminStalePaymentReconcileResult>(response.data as any);
      setStaleReconcileResult(data);
      toast.success(
        `Stale reconciliation complete: ${data.updated} updated out of ${data.scanned} scanned.`,
      );
      void loadPayments();
      void loadOverview();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to reconcile stale payments');
    } finally {
      setBusyKey(null);
    }
  }, [loadOverview, loadPayments]);

  const handleRepairCustomSettlements = useCallback(async () => {
    if (!canProcess || maintenanceLock.current) return;
    maintenanceLock.current = true;
    setBusyKey('repair:custom-settlements');
    try {
      const response = await adminFinanceApi.repairCustomOrderSettlements({ limit: 50 });
      const data = unwrapApiResponse<{
        scanned: number;
        repaired: number;
        limit: number;
        message: string;
      }>(response.data as any);
      toast.success(
        data?.message ||
          `Custom settlement repair: ${data?.repaired ?? 0} repaired of ${data?.scanned ?? 0} scanned.`,
      );
      void loadOverview();
      void loadEscrow();
      void loadTransactions();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to repair custom-order settlements');
    } finally {
      maintenanceLock.current = false;
      setRepairConfirmation(false);
      setBusyKey(null);
    }
  }, [canProcess, loadEscrow, loadOverview, loadTransactions]);

  const handleLoadMoreReconciliationItems = useCallback(async () => {
    if (!reconciliationItemsCursor) return;
    const requestId = nextRequest('reconciliation');
    setBusyKey('reconciliation:more');
    try {
      const response = await adminFinanceApi.listReconciliationItemsPage({
        take: '30',
        cursor: reconciliationItemsCursor,
        ...(reconciliationStatusFilter ? { status: reconciliationStatusFilter } : {}),
      });
      const page = unwrapApiResponse<AdminReconciliationPage<AdminReconciliationItem>>(response.data as any);
      if (!isLatest('reconciliation', requestId)) return;
      setReconciliationItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...(page?.items ?? []).filter((item) => !seen.has(item.id))];
      });
      setReconciliationItemsCursor(page?.nextCursor ?? null);
    } catch (error: any) {
      if (isLatest('reconciliation', requestId)) {
        toast.error(error?.response?.data?.message || 'Unable to load more reconciliation items');
      }
    } finally {
      setBusyKey(null);
    }
  }, [isLatest, nextRequest, reconciliationItemsCursor, reconciliationStatusFilter]);

  const handleResumeReconciliationRun = useCallback(
    async (run: AdminReconciliationRun) => {
      setBusyKey(`resume:${run.id}`);
      try {
        await adminFinanceApi.resumeReconciliationRun(run.id);
        toast.success(`${prettify(run.scope)} reconciliation resumed`);
        void loadReconciliation();
        void loadOverview();
      } catch (error: any) {
        toast.error(error?.response?.data?.message || 'Unable to resume reconciliation run');
      } finally {
        setBusyKey(null);
      }
    },
    [loadOverview, loadReconciliation],
  );

  const handleReconciliationAction = useCallback(
    async (item: AdminReconciliationItem, action: 'claim' | 'release' | 'resolve', note = '') => {
      if (!canProcess || maintenanceLock.current) return false;
      const normalizedNote = note.trim();
      if (action === 'resolve' && !normalizedNote) return false;
      maintenanceLock.current = true;
      setBusyKey(`${action}:${item.id}`);
      try {
        if (action === 'claim') await adminFinanceApi.claimReconciliationItem(item.id);
        if (action === 'release') await adminFinanceApi.releaseReconciliationItem(item.id, normalizedNote || undefined);
        if (action === 'resolve') await adminFinanceApi.resolveReconciliationItem(item.id, normalizedNote);
        toast.success(`Reconciliation item ${action === 'release' ? 'released' : action === 'resolve' ? 'resolved' : 'claimed'}`);
        void loadReconciliation();
        void loadOverview();
        return true;
      } catch (error: any) {
        toast.error(error?.response?.data?.message || 'Reconciliation action failed');
        return false;
      } finally {
        maintenanceLock.current = false;
        setBusyKey(null);
      }
    },
    [canProcess, loadOverview, loadReconciliation],
  );

  const openReconciliationDecision = (item: AdminReconciliationItem, action: 'release' | 'resolve') => {
    if (!canProcess || maintenanceLock.current) return;
    setReconciliationNote('');
    setReconciliationDecision({ item, action });
  };
  const closeReconciliationDecision = () => {
    if (maintenanceLock.current) return;
    setReconciliationDecision(null);
    setReconciliationNote('');
  };

  const openCreateRule = useCallback(() => {
    setEditingRule(null);
    setCommissionDraft(emptyCommissionDraft());
    setCommissionModalOpen(true);
  }, []);

  const openEditRule = useCallback((rule: AdminCommissionRule) => {
    setEditingRule(rule);
    setCommissionDraft({
      name: rule.name,
      scope: rule.scope,
      brandId: String(rule.brandId || ''),
      currency: String(rule.currency || 'NGN'),
      ratePercent: String(rule.ratePercent || ''),
      minFeeAmount: String(rule.minFeeAmount || ''),
      maxFeeAmount: String(rule.maxFeeAmount || ''),
      isDefault: Boolean(rule.isDefault),
      isActive: Boolean(rule.isActive),
    });
    setCommissionModalOpen(true);
  }, []);

  const closeRuleModal = useCallback(() => {
    setEditingRule(null);
    setCommissionDraft(emptyCommissionDraft());
    setCommissionModalOpen(false);
  }, []);

  const submitRule = useCallback(async () => {
    const name = commissionDraft.name.trim();
    const ratePercent = Number(commissionDraft.ratePercent || 0);
    if (!name) {
      toast.error('Rule name is required');
      return;
    }
    if (!Number.isFinite(ratePercent) || ratePercent < 0) {
      toast.error('Commission rate must be a valid number');
      return;
    }

    setCommissionSubmitting(true);
    try {
      if (editingRule) {
        await adminFinanceApi.updateCommissionRule(editingRule.id, {
          name,
          currency: commissionDraft.currency.trim().toUpperCase(),
          ratePercent,
          minFeeAmount: parseOptionalNumber(commissionDraft.minFeeAmount) ?? null,
          maxFeeAmount: parseOptionalNumber(commissionDraft.maxFeeAmount) ?? null,
          isDefault: commissionDraft.isDefault,
          isActive: commissionDraft.isActive,
        });
        toast.success('Commission rule updated');
      } else {
        await adminFinanceApi.createCommissionRule({
          name,
          scope: commissionDraft.scope,
          brandId: commissionDraft.scope === 'BRAND' ? commissionDraft.brandId.trim() || null : null,
          currency: commissionDraft.currency.trim().toUpperCase(),
          ratePercent,
          minFeeAmount: parseOptionalNumber(commissionDraft.minFeeAmount) ?? null,
          maxFeeAmount: parseOptionalNumber(commissionDraft.maxFeeAmount) ?? null,
          isDefault: commissionDraft.isDefault,
          isActive: commissionDraft.isActive,
        });
        toast.success('Commission rule created');
      }
      closeRuleModal();
      void loadCommissionRules();
      void loadOverview();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to save commission rule');
    } finally {
      setCommissionSubmitting(false);
    }
  }, [closeRuleModal, commissionDraft, editingRule, loadCommissionRules, loadOverview]);

  const transactionGroups = useMemo(() => {
    const groups = new Map<string, TransactionGroup>();

    for (const transaction of transactions) {
      const key =
        transaction.referenceId
          ? `${transaction.referenceType ?? 'UNKNOWN'}:${transaction.referenceId}`
          : `entry:${transaction.id}`;

      const existing = groups.get(key);
      const amount = Number(transaction.totalAmount) || 0;
      const at = transaction.createdAt;

      if (!existing) {
        groups.set(key, {
          key,
          referenceType: transaction.referenceType ?? null,
          referenceId: transaction.referenceId ?? null,
          title: transaction.referenceTitle || transaction.description || 'Untitled',
          brandName: transaction.brand?.name ?? null,
          buyerName: transaction.buyerName ?? null,
          currency: transaction.currency,
          gross: amount,
          latestAt: at,
          typeCounts: { [transaction.type]: 1 },
          items: [transaction],
        });
        continue;
      }

      existing.gross += amount;
      existing.items.push(transaction);
      existing.typeCounts[transaction.type] = (existing.typeCounts[transaction.type] ?? 0) + 1;
      if (at && (!existing.latestAt || new Date(at) > new Date(existing.latestAt))) {
        existing.latestAt = at;
      }
      existing.title = existing.title === 'Untitled'
        ? transaction.referenceTitle || transaction.description || existing.title
        : existing.title;
      existing.brandName = existing.brandName ?? transaction.brand?.name ?? null;
      existing.buyerName = existing.buyerName ?? transaction.buyerName ?? null;
    }

    return [...groups.values()]
      .map((group) => ({
        ...group,
        items: [...group.items].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
      }))
      .sort((a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime());
  }, [transactions]);

  return (
    <div className="space-y-6">
      <AdminBreadcrumb segments={[{ label: 'Finance' }]} />
      {isSuperAdmin && canProcess && <StandardDeliveryPilot />}
      <QueueRefundAttention />
      <SubscriptionCompensations />
      <section className="space-y-3 rounded-2xl border border-violet-200 p-4 dark:border-violet-900">
        <h2 className="font-bold">Custom-order capture liabilities</h2>
        <div className="grid grid-cols-2 gap-3"><div><p className="text-xs">Waiting-order holds</p><p className="font-bold tabular-nums">{overview?.queuedCustomHeldAmount == null ? 'Awaiting reconciliation summary' : amountOf(overview.queuedCustomHeldAmount, overview.currency)}</p></div><div><p className="text-xs">Custom-order refunds outstanding</p><p className="font-bold tabular-nums">{overview?.pendingRefundAmount == null ? 'Awaiting reconciliation summary' : amountOf(overview.pendingRefundAmount, overview.currency)}</p></div></div>
        <p className="text-xs text-slate-600 dark:text-slate-300">Pending and Up Next captures remain liabilities, separate from earned commission and payout eligibility. Refunds may be pending, settled or need attention. Payment totals include each capture once; partial refunds affect only their recorded custom-order share.</p>
      </section>

      <div className="flex border-b border-black/10 dark:border-white/10 gap-6">
        <button
          type="button"
          onClick={() => navigate('/admin/finance')}
          className="pb-3 text-sm font-semibold transition-all border-b-2 border-purple-600 text-purple-600 dark:border-purple-400 dark:text-purple-400"
        >
          Finance Control
        </button>
        <button
          type="button"
          onClick={() => navigate('/admin/finance/settlement-policies')}
          className="pb-3 text-sm font-semibold transition-all border-b-2 border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          Settlement Policies
        </button>
      </div>

      <section className="neu-recessed-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">📒 Finance Console</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
              Admin source of truth for captured payments, escrow, ledger activity, commission rules, reconciliation, and generated finance documents.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={refreshCurrentTab}
              className="neu-pressed-button px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              🔄 Refresh
            </button>
          </div>
        </div>

        {overviewFailed ? <p role="status" className="mt-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">{overview ? `Finance overview could not be refreshed. Showing previously loaded figures${overviewLoadedAt ? ` from ${overviewLoadedAt.toLocaleString()}` : ''}.` : 'Finance overview unavailable. Totals cannot be confirmed.'}</p> : null}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {/* Skeletons only before the first figures arrive. On the 20s
              refresh the cards keep their values and simply change when the
              new ones land. */}
          {overviewLoading && !overview ? (
            [1, 2, 3, 4].map((item) => <div key={item} className="h-28 animate-pulse rounded-3xl bg-slate-100 dark:bg-white/[0.04]" />)
          ) : (
            <>
              <MetricCard label="Paid payment attempts" value={amountOf(overview?.gmv, overview?.currency)} note="Currently recorded as paid" />
              <MetricCard label="Commissions" value={amountOf(overview?.totalCommissions, overview?.currency)} note="Platform revenue" />
              <MetricCard label="Payouts" value={amountOf(overview?.totalPayouts, overview?.currency)} note="Paid out to brands" />
              <MetricCard label="Refunds" value={amountOf(overview?.totalRefunds, overview?.currency)} note="Money returned out" />
            </>
          )}
        </div>

        {overview ? (
          <div className="mt-4 grid gap-3 md:grid-cols-4">
            <PillStat label="Pending payouts" value={String(overview.pendingPayouts ?? '—')} />
            <PillStat label="Open escrow" value={String(overview.activeEscrowHolds ?? '—')} />
            <PillStat label="Unresolved reconciliation" value={String(overview.unresolvedReconciliationItems ?? '—')} />
            <button type="button" onClick={() => setActiveTab('payments')} className="rounded-2xl border border-black/10 px-3 py-2 text-sm font-semibold text-primary dark:border-white/10">Review payments</button>
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden neu-recessed-card">
        <div className="border-b border-black/5 px-4 py-3 dark:border-white/5">
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            {FINANCE_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeTab === tab.key
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[76vh] overflow-y-auto px-4 py-4">
          {activeTab === 'overview' && (
            <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
              <Panel title="Recent Reconciliation Runs" description="Latest finance integrity jobs">
                <TableWrap loading={overviewLoading} empty={!overview?.recentRuns?.length} emptyMessage={overviewFailed && !overview ? "Reconciliation runs unavailable." : "No reconciliation runs yet."}>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                        <th className="px-4 py-3 font-medium">Scope</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Started</th>
                        <th className="px-4 py-3 font-medium">Items</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(overview?.recentRuns ?? []).map((run) => (
                        <tr key={run.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{prettify(run.scope)}</td>
                          <td className="px-4 py-3"><Badge tone={toneFor(run.status, 'run')} label={prettify(run.status)} /></td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(run.startedAt)}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{run._count?.items ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>

              <Panel title="Recent Finance Documents" description="Newest receipts and statements">
                <TableWrap loading={overviewLoading} empty={!overview?.recentDocuments?.length} emptyMessage={overviewFailed && !overview ? "Finance documents unavailable." : "No finance documents yet."}>
                  <div className="space-y-2">
                    {(overview?.recentDocuments ?? []).map((document) => (
                      <button
                        key={document.id}
                        type="button"
                        onClick={() => void openDocumentDetail(document.id)}
                        className="w-full rounded-2xl border border-black/5 bg-slate-50/70 px-4 py-3 text-left transition hover:border-slate-300 hover:bg-slate-100/80 dark:border-white/5 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{prettify(document.type)}</div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{document.documentNumber} • {formatDate(document.issuedAt)}</div>
                          </div>
                          <Badge tone={toneFor(document.status, 'document')} label={prettify(document.status)} />
                        </div>
                      </button>
                    ))}
                  </div>
                </TableWrap>
              </Panel>

              {overview?.settlementState ? (
                <Panel title="Settlement State" description="Held, released, pending, eligible, refunded, and wallet-visible settlement totals.">
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <MetricCard label="Total held funds" value={amountOf(overview.settlementState.totalHeldFunds, overview.settlementState.currency || overview.currency)} note="Held across standard and custom orders" />
                    <MetricCard label="Upfront released" value={amountOf(overview.settlementState.upfrontReleasedFunds, overview.settlementState.currency || overview.currency)} note="Released upfront portions" />
                    <MetricCard label="Final release pending" value={amountOf(overview.settlementState.finalReleasePendingFunds, overview.settlementState.currency || overview.currency)} note="Waiting for trigger or delay" />
                    <MetricCard label="Final release eligible" value={amountOf(overview.settlementState.finalReleaseEligibleFunds, overview.settlementState.currency || overview.currency)} note="Ready for payout eligibility" />
                    <MetricCard label="Frozen funds" value={amountOf(overview.settlementState.frozenFunds, overview.settlementState.currency || overview.currency)} note="Temporarily blocked funds" />
                    <MetricCard label="Refunded funds" value={amountOf(overview.settlementState.refundedFunds, overview.settlementState.currency || overview.currency)} note="Refunded or reversed settlement value" />
                    <MetricCard label="Brand wallet available" value={amountOf(overview.settlementState.availableBrandWalletFunds, overview.settlementState.currency || overview.currency)} note="Available brand wallet funds" />
                    <MetricCard label="Payout pending" value={amountOf(overview.settlementState.payoutPendingFunds, overview.settlementState.currency || overview.currency)} note="Queued or in-process payouts" />
                    <MetricCard label="Paid out" value={amountOf(overview.settlementState.paidOutFunds, overview.settlementState.currency || overview.currency)} note="Already paid to brands" />
                  </div>
                </Panel>
              ) : null}
            </div>
          )}

          {activeTab === 'payments' && (
            <Panel title="Payment Attempts" description="Every captured or attempted payment across standard and custom orders">
              <div className="grid gap-3 pb-4 md:grid-cols-2 xl:grid-cols-4">
                <UniversalSelect value={paymentStatusFilter} onChange={setPaymentStatusFilter} options={SELECTS.paymentStatus} placeholder="Status" />
                <UniversalSelect value={paymentGatewayFilter} onChange={setPaymentGatewayFilter} options={SELECTS.paymentGateway} placeholder="Gateway" />
                <UniversalSelect value={paymentSubjectFilter} onChange={setPaymentSubjectFilter} options={SELECTS.paymentSubject} placeholder="Subject" />
                <InputShell>
                  <input value={paymentQuery} onChange={(event) => setPaymentQuery(event.target.value)} placeholder="Reference or gateway" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400 dark:text-white" />
                </InputShell>
              </div>
              {canProcess && (
                <div className="mb-4 rounded-2xl border border-black/10 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  {/* The window and scan size are the server's business, not
                      the admin's: the same ten-minute cron runs this with its
                      own bounds, and two number boxes asked for a decision
                      nobody had grounds to make. The action keeps the server
                      defaults. */}
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-col items-start gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReconcileStalePayments()}
                        disabled={busyKey === 'payments:reconcile-stale'}
                        className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950"
                      >
                        {busyKey === 'payments:reconcile-stale' ? 'Reconciling...' : '🧹 Reconcile stale payments'}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Re-verifies old pending attempts and updates status safely.
                      </p>
                    </div>
                  </div>

                  {staleReconcileResult && (
                    <div className="mt-3 rounded-2xl border border-black/10 bg-white/80 px-3 py-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Last run: scanned {staleReconcileResult.scanned}, updated {staleReconcileResult.updated}, skipped {staleReconcileResult.skipped.length}, failed {staleReconcileResult.failed.length}
                      </div>
                      {staleReconcileResult.reconciled.length > 0 ? (
                        <div className="mt-1">
                          Reconciled: {staleReconcileResult.reconciled.slice(0, 5).join(', ')}
                          {staleReconcileResult.reconciled.length > 5 ? '...' : ''}
                        </div>
                      ) : null}
                      {staleReconcileResult.failed.length > 0 ? (
                        <div className="mt-1 text-rose-600 dark:text-rose-300">
                          Failures: {staleReconcileResult.failed.slice(0, 3).map((item) => `${item.reference} (${item.reason})`).join(', ')}
                          {staleReconcileResult.failed.length > 3 ? '...' : ''}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
              <TableWrap loading={paymentsLoading} empty={!payments.length} emptyMessage="No payment attempts matched the current filters.">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                      <th className="px-4 py-3 font-medium">Reference</th>
                      <th className="px-4 py-3 font-medium">Buyer</th>
                      <th className="px-4 py-3 font-medium">Brands</th>
                      <th className="px-4 py-3 font-medium">Orders</th>
                      <th className="px-4 py-3 font-medium">Payment amounts</th>
                      <th className="px-4 py-3 font-medium">Gateway</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((attempt) => {
                    const breakdown = readPaymentBreakdown(attempt.paymentBreakdown, attempt.currency);
                    return (
                      <tr key={attempt.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{attempt.reference}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{prettify(attempt.subjectType)} • {formatDate(attempt.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{attempt.buyer?.name || '—'}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{attempt.brands.map((brand) => brand.name || compactId(brand.id)).join(', ') || '—'}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{attempt.orders.map((order) => order.title).join(', ') || '—'}</td>
                        <td className="px-4 py-3 text-slate-900 dark:text-white">
                          <div className="font-semibold">{breakdown ? formatPaymentMinor(breakdown.transactionNetMinor, breakdown.currency) : amountOf(attempt.amount, attempt.currency)} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Before processing fee</span></div>
                          {breakdown && <>
                            <div className="text-xs text-slate-500 dark:text-slate-400">Buyer processing fee <span className="font-semibold">{breakdown.processingFeeMinor != null ? formatPaymentMinor(breakdown.processingFeeMinor, breakdown.currency) : 'Not recorded'}</span></div>
                            <div className="font-bold text-primary">{breakdown.totalDebitedMinor != null ? formatPaymentMinor(breakdown.totalDebitedMinor, breakdown.currency) : 'Not verified'} <span className="text-xs font-normal">{breakdown.evidence === 'REVIEW' ? 'Debit under review' : 'Bank debit'}</span></div>
                          </>}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{prettify(attempt.gateway)} • {attempt.providerMode}</td>
                        <td className="px-4 py-3"><Badge tone={toneFor(attempt.status, 'payment')} label={prettify(attempt.status)} /></td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => navigate(`/admin/finance/payments/${encodeURIComponent(attempt.reference)}`)} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                            Inspect
                          </button>
                        </td>
                      </tr>
                     ); })}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}

          {activeTab === 'escrow' && (
            <Panel title="Escrow Holds" description="Held funds, frozen positions, and manual-release controls">
              <div className="grid gap-3 pb-4 md:max-w-sm">
                <UniversalSelect value={escrowStatusFilter} onChange={setEscrowStatusFilter} options={SELECTS.escrowStatus} placeholder="Hold status" />
              </div>
              <TableWrap loading={escrowLoading} empty={!escrowHolds.length} emptyMessage="No escrow holds matched the current filters.">
                <table className="w-full min-w-[1140px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                      <th className="px-4 py-3 font-medium">Reference</th>
                      <th className="px-4 py-3 font-medium">Brand</th>
                      <th className="px-4 py-3 font-medium">Buyer</th>
                      <th className="px-4 py-3 font-medium">Gross</th>
                      <th className="px-4 py-3 font-medium">Commission</th>
                      <th className="px-4 py-3 font-medium">Released (net)</th>
                      <th className="px-4 py-3 font-medium">Still held (net)</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {escrowHolds.map((hold) => (
                      <tr key={hold.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{hold.title}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{prettify(hold.holdType)} • {compactId(hold.referenceId)}</div>
                          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Gross = Commission + Released net + Held net
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{hold.brand?.name || '—'}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{hold.buyerName || '—'}</td>
                        <td className="px-4 py-3 text-slate-900 dark:text-white">{amountOf(hold.grossAmount, hold.currency)}</td>
                        <td className="px-4 py-3 text-amber-700 dark:text-amber-300">{amountOf(hold.commissionAmount ?? 0, hold.currency)}</td>
                        <td className="px-4 py-3 text-sky-700 dark:text-sky-300">{amountOf(hold.releasedNetAmount, hold.currency)}</td>
                        <td className="px-4 py-3 font-semibold text-rose-700 dark:text-rose-300">
                          {amountOf(hold.heldNetAmount, hold.currency)}
                          <div className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Brand net total {amountOf(hold.netBrandAmount ?? hold.releasedNetAmount + hold.heldNetAmount, hold.currency)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={toneFor(hold.status, 'escrow')} label={prettify(hold.status)} />
                          {hold.frozenReason ? <div className="mt-1 text-xs text-rose-600 dark:text-rose-300">{hold.frozenReason}</div> : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => void openReference(hold.holdType === 'CUSTOM_ORDER' ? 'CustomOrder' : 'Order', hold.referenceId)} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                              View order
                            </button>
                            {canProcess && hold.canManualRelease && (
                              <button type="button" onClick={() => void handleEscrowAction(hold, 'release')} disabled={busyKey === `release:${hold.id}`} className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
                                Release
                              </button>
                            )}
                            {canProcess && hold.holdType === 'STANDARD_ORDER' && hold.status !== 'FROZEN' && (
                              <button type="button" onClick={() => void handleEscrowAction(hold, 'freeze')} disabled={busyKey === `freeze:${hold.id}`} className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
                                Freeze
                              </button>
                            )}
                            {canProcess && hold.holdType === 'STANDARD_ORDER' && hold.status === 'FROZEN' && (
                              <button type="button" onClick={() => void handleEscrowAction(hold, 'unfreeze')} disabled={busyKey === `unfreeze:${hold.id}`} className="rounded-full bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
                                Unfreeze
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}

          {activeTab === 'transactions' && (
            <Panel title="Ledger Transactions" description="Filterable payment, release, payout, refund, and reversal activity">
              <div className="grid gap-3 pb-4 md:grid-cols-2 xl:grid-cols-4">
                <UniversalSelect value={transactionTypeFilter} onChange={setTransactionTypeFilter} options={SELECTS.transactionType} placeholder="Transaction type" />
                <UniversalSelect value={transactionReferenceFilter} onChange={setTransactionReferenceFilter} options={SELECTS.transactionReference} placeholder="Reference type" />
                <InputShell>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Date from</div>
                  <input type="date" value={transactionDateFrom} onChange={(event) => setTransactionDateFrom(event.target.value)} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" />
                </InputShell>
                <InputShell>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Date to</div>
                  <input type="date" value={transactionDateTo} onChange={(event) => setTransactionDateTo(event.target.value)} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" />
                </InputShell>
              </div>
              <TableWrap loading={transactionsLoading} empty={!transactionGroups.length} emptyMessage="No ledger transactions matched the current filters.">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                      <th className="px-4 py-3 font-medium">Order</th>
                      <th className="px-4 py-3 font-medium">Activity</th>
                      <th className="px-4 py-3 font-medium">Parties</th>
                      <th className="px-4 py-3 font-medium">Last movement</th>
                      <th className="px-4 py-3 text-right font-medium">Total</th>
                      <th className="px-4 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {transactionGroups.map((group) => (
                      <tr
                        key={group.key}
                        className="border-b border-black/5 transition-colors last:border-b-0 hover:bg-slate-50/70 dark:border-white/5 dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{group.title}</div>
                          <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wide text-slate-400">
                            {prettify(group.referenceType)} {compactId(group.referenceId)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {Object.entries(group.typeCounts).map(([type, count]) => (
                              <LedgerTypeChip key={type} type={type} count={count} />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="italic text-slate-700 dark:text-slate-200">{group.brandName || '—'}</div>
                          <div className="mt-0.5 text-xs italic text-slate-500 dark:text-slate-400">
                            {group.buyerName || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-700 dark:text-slate-200">{relativeTime(group.latestAt)}</div>
                          <div className="mt-0.5 text-xs text-slate-400">{formatDate(group.latestAt)}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                            {amountOf(group.gross, group.currency)}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">
                            {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedTransactionGroup(group)}
                              className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                            >
                              Activity
                            </button>
                            <button
                              type="button"
                              onClick={() => void openReference(group.referenceType, group.referenceId)}
                              className="rounded-full bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950"
                            >
                              Order
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}

          {activeTab === 'commission' && (
            <Panel title="Commission Rules" description="Platform and brand-specific commission configuration">
              <div className="mb-4 flex justify-end">
                {canProcess && (
                  <button type="button" onClick={openCreateRule} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950">
                    ➕ New rule
                  </button>
                )}
              </div>
              <TableWrap loading={commissionLoading} empty={!commissionRules.length} emptyMessage="No commission rules found.">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                      <th className="px-4 py-3 font-medium">Rule</th>
                      <th className="px-4 py-3 font-medium">Scope</th>
                      <th className="px-4 py-3 font-medium">Currency</th>
                      <th className="px-4 py-3 font-medium">Rate</th>
                      <th className="px-4 py-3 font-medium">Min fee</th>
                      <th className="px-4 py-3 font-medium">Max fee</th>
                      <th className="px-4 py-3 font-medium">State</th>
                      {canProcess && <th className="px-4 py-3 font-medium">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {commissionRules.map((rule) => (
                      <tr key={rule.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{rule.name}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {rule.id.startsWith('system-config-')
                              ? 'System fallback rule'
                              : rule.isDefault
                                ? 'Default rule'
                                : 'Specific override'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{prettify(rule.scope)}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{rule.currency || '—'}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{rule.ratePercent}%</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{rule.minFeeAmount || '—'}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{rule.maxFeeAmount || '—'}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{rule.isActive ? 'Active' : 'Inactive'}{rule.isDefault ? ' • Default' : ''}</td>
                        {canProcess && (
                          <td className="px-4 py-3">
                            {rule.id.startsWith('system-config-') ? (
                              <span className="inline-flex rounded-full border border-dashed border-black/20 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:border-white/20 dark:text-slate-400">
                                Read only
                              </span>
                            ) : (
                              <button type="button" onClick={() => openEditRule(rule)} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                                Edit
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}

          {activeTab === 'reconciliation' && (
            <div className="space-y-4">
              <Panel title="Reconciliation Runs" description="Trigger and inspect integrity jobs">
                <div className="mb-4 flex flex-wrap gap-2">
                  {canProcess && (
                    <>
                      <button type="button" onClick={() => void handleRunReconciliation('PAYMENTS')} disabled={busyKey === 'run:PAYMENTS'} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950">
                        {busyKey === 'run:PAYMENTS' ? 'Running...' : '💳 Run payments'}
                      </button>
                      <button type="button" onClick={() => void handleRunReconciliation('PAYOUTS')} disabled={busyKey === 'run:PAYOUTS'} className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                        {busyKey === 'run:PAYOUTS' ? 'Running...' : '💰 Run payouts'}
                      </button>
                    </>
                  )}
                </div>
                <TableWrap loading={reconciliationLoading} empty={!reconciliationRuns.length} emptyMessage="No reconciliation runs yet.">
                  <table className="w-full min-w-[960px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                        <th className="px-4 py-3 font-medium">Scope</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Started</th>
                        <th className="px-4 py-3 font-medium">Completed</th>
                        <th className="px-4 py-3 font-medium">Items</th>
                        <th className="px-4 py-3 font-medium">Coverage</th>
                        <th className="px-4 py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reconciliationRuns.map((run) => {
                        const coverage = describeReconciliationCoverage(run.coverage);
                        return (
                        <tr key={run.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{prettify(run.scope)}</td>
                          <td className="px-4 py-3"><Badge tone={toneFor(run.status, 'run')} label={prettify(run.status)} /></td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(run.startedAt)}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(run.completedAt || run.failedAt)}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{run._count?.items ?? '—'}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                            {coverage.label}
                            {coverage.note && <small className="block">{coverage.note}</small>}
                          </td>
                          <td className="px-4 py-3">
                            {canProcess && run.status !== 'COMPLETED' && run.coverage?.tracked ? (
                              <button type="button" onClick={() => void handleResumeReconciliationRun(run)} disabled={busyKey === `resume:${run.id}`} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                                {busyKey === `resume:${run.id}` ? 'Resuming…' : 'Resume'}
                              </button>
                            ) : '—'}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>

              <Panel title="Reconciliation Queue" description="Claim, release, or resolve live finance exceptions">
                <div className="grid gap-3 pb-4 md:max-w-sm">
                  <UniversalSelect value={reconciliationStatusFilter} onChange={setReconciliationStatusFilter} options={SELECTS.reconciliationStatus} placeholder="Exception status" />
                </div>
                <TableWrap loading={reconciliationLoading} empty={!reconciliationItems.length} emptyMessage="No reconciliation items matched the current filters.">
                  <table className="w-full min-w-[1020px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                        <th className="px-4 py-3 font-medium">Summary</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Reference</th>
                        <th className="px-4 py-3 font-medium">Expected</th>
                        <th className="px-4 py-3 font-medium">Actual</th>
                        <th className="px-4 py-3 font-medium">Assigned</th>
                        <th className="px-4 py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reconciliationItems.map((item) => (
                        <tr key={item.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{item.summary}</div>
                            {item.resolutionNote ? <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.resolutionNote}</div> : null}
                          </td>
                          <td className="px-4 py-3"><Badge tone={toneFor(item.status, 'reconciliation')} label={prettify(item.status)} /></td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{prettify(item.referenceType)} {compactId(item.referenceId)}</td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{amountOf(item.expectedAmount, item.currency || 'NGN')}</td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{amountOf(item.actualAmount, item.currency || 'NGN')}</td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.assignedAdminId ? compactId(item.assignedAdminId) : 'Unclaimed'}</td>
                          <td className="px-4 py-3">
                            {canProcess && item.status !== 'RESOLVED' ? (
                              <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={() => void handleReconciliationAction(item, 'claim')} disabled={busyKey === `claim:${item.id}`} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">Claim</button>
                                <button type="button" onClick={() => openReconciliationDecision(item, 'release')} disabled={busyKey === `release:${item.id}`} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">Release</button>
                                <button type="button" onClick={() => openReconciliationDecision(item, 'resolve')} disabled={busyKey === `resolve:${item.id}`} className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">Resolve</button>
                              </div>
                            ) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                {reconciliationItemsCursor ? (
                  <div className="pt-4">
                    <button type="button" onClick={() => void handleLoadMoreReconciliationItems()} disabled={busyKey === 'reconciliation:more'} className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                      {busyKey === 'reconciliation:more' ? 'Loading…' : 'Load more'}
                    </button>
                  </div>
                ) : null}
              </Panel>
              {canProcess ? (
                <Panel title="Maintenance" description="Run checks or repair an identified settlement issue. These are not routine refresh actions.">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void handleRunReconciliation('LEDGER_INTEGRITY')} disabled={Boolean(busyKey)} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950">{busyKey === 'run:LEDGER_INTEGRITY' ? 'Running…' : '🧾 Run ledger check'}</button>
                    <button type="button" onClick={() => setRepairConfirmation(true)} disabled={Boolean(busyKey)} className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-60 dark:border-white/10">🛠️ Repair custom settlements</button>
                  </div>
                </Panel>
              ) : null}
            </div>
          )}

          {activeTab === 'documents' && (
            <Panel title="Financial Documents" description="Receipts, settlement statements, commission invoices, and credit notes">
              <div className="grid gap-3 pb-4 md:max-w-sm">
                <UniversalSelect value={documentTypeFilter} onChange={setDocumentTypeFilter} options={SELECTS.documentType} placeholder="Document type" />
              </div>
              <TableWrap loading={documentsLoading} empty={!documents.length} emptyMessage="No documents matched the current filters.">
                <table className="w-full min-w-[920px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-slate-500 dark:border-white/5 dark:text-slate-400">
                      <th className="px-4 py-3 font-medium">Document</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Gross</th>
                      <th className="px-4 py-3 font-medium">Commission</th>
                      <th className="px-4 py-3 font-medium">Net</th>
                      <th className="px-4 py-3 font-medium">Issued</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.id} className="border-b border-black/5 last:border-b-0 dark:border-white/5">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{prettify(document.type)}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{document.documentNumber}</div>
                        </td>
                        <td className="px-4 py-3"><Badge tone={toneFor(document.status, 'document')} label={prettify(document.status)} /></td>
                        <td className="px-4 py-3 text-slate-900 dark:text-white">{amountOf(document.grossAmount, document.currency)}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{amountOf(document.commissionAmount, document.currency)}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{amountOf(document.netAmount, document.currency)}</td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(document.issuedAt)}</td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => void openDocumentDetail(document.id)} className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}
        </div>
      </section>

      <Modal open={repairConfirmation && canProcess} onClose={() => { if (!maintenanceLock.current) setRepairConfirmation(false); }} title="Repair custom settlements?" size="sm">
        <div className="space-y-4">
          <p className="text-sm">This maintenance operation examines up to 50 custom-order settlements and may repair their recorded allocations. Run it only after identifying a settlement issue.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={maintenanceLock.current} onClick={() => setRepairConfirmation(false)} className="neu-pressed-button px-4 py-2 text-sm font-semibold">Cancel</button>
            <button type="button" disabled={Boolean(busyKey)} onClick={() => void handleRepairCustomSettlements()} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950">{busyKey === 'repair:custom-settlements' ? 'Repairing…' : 'Confirm repair'}</button>
          </div>
        </div>
      </Modal>
      <Modal open={Boolean(reconciliationDecision) && canProcess} onClose={closeReconciliationDecision} title={reconciliationDecision?.action === 'resolve' ? 'Resolve reconciliation item' : 'Release reconciliation item'} size="sm">
        {reconciliationDecision ? <form className="space-y-4" onSubmit={async event => {
          event.preventDefault();
          if (await handleReconciliationAction(reconciliationDecision.item, reconciliationDecision.action, reconciliationNote)) {
            setReconciliationDecision(null);
            setReconciliationNote('');
          }
        }}>
          <p className="break-words text-sm">{reconciliationDecision.item.summary}</p>
          <label className="block space-y-1 text-sm font-semibold">
            <span>{reconciliationDecision.action === 'resolve' ? 'Resolution note' : 'Release reason (optional)'}</span>
            <textarea value={reconciliationNote} onChange={event => setReconciliationNote(event.target.value)} required={reconciliationDecision.action === 'resolve'} disabled={Boolean(busyKey)} rows={4} className="block w-full rounded-xl border border-black/10 bg-white px-3 py-2 font-normal dark:border-white/10 dark:bg-slate-900" />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={Boolean(busyKey)} onClick={closeReconciliationDecision} className="neu-pressed-button px-4 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={Boolean(busyKey) || (reconciliationDecision.action === 'resolve' && !reconciliationNote.trim())} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950">{busyKey ? 'Working…' : reconciliationDecision.action === 'resolve' ? 'Confirm resolution' : 'Confirm release'}</button>
          </div>
        </form> : null}
      </Modal>

      <Modal
        open={Boolean(orderDetailKind)}
        onClose={closeOrderDetail}
        title={
          orderDetailKind === 'CUSTOM'
            ? customOrderDetail
              ? `🧵 ${customOrderDetail.source.title || 'Custom order'}`
              : '🧵 Custom order'
            : standardOrderDetail
              ? `🧾 Standard ${compactId(standardOrderDetail.id)}`
              : '🧾 Standard order'
        }
        size="xl"
      >
        {orderDetailLoading ? (
          <LoaderBlock />
        ) : orderDetailError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            {orderDetailError}
          </div>
        ) : orderDetailKind === 'STANDARD' && standardOrderDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={orderStatusTone(standardOrderDetail.status)} label={prettify(standardOrderDetail.status)} />
              <Badge tone={toneFor(standardOrderDetail.paymentStatus, 'payment')} label={prettify(standardOrderDetail.paymentStatus)} />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard
                label="Order total"
                value={amountOf(standardOrderDetail.totalAmount, standardOrderDetail.currency || 'NGN')}
                note={`Created ${formatDate(standardOrderDetail.createdAt)}`}
              />
              <MetricCard
                label="Buyer"
                value={standardOrderDetail.customerName || 'Buyer'}
                note={standardOrderDetail.customerEmail || 'No buyer email'}
              />
              <MetricCard
                label="Payment reference"
                value={standardOrderDetail.paymentReference || 'Not recorded'}
                note={standardOrderDetail.paymentMethod || 'Payment method unavailable'}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
              <Panel title="Order snapshot" description="Buyer, delivery, and fulfillment information without leaving finance.">
                <DetailList
                  items={[
                    { label: 'Brand', value: standardOrderDetail.brand?.name || 'Brand' },
                    { label: 'Buyer phone', value: standardOrderDetail.customerPhone || 'Not captured' },
                    { label: 'Shipping address', value: standardOrderDetail.formattedShippingAddress || 'Not captured' },
                    { label: 'Delivered at', value: formatDate(standardOrderDetail.deliveredAt) },
                    { label: 'Updated at', value: formatDate(standardOrderDetail.updatedAt) },
                    { label: 'Items', value: String(standardOrderDetail.orderItems?.length ?? 0) },
                  ]}
                />
              </Panel>

              <Panel title="Finance breakdown" description="Compact receipt-style order math for finance review.">
                <DetailList
                  items={[
                    {
                      label: 'Item subtotal',
                      value: amountOf(
                        standardOrderDetail.financeBreakdown?.itemSubtotal ?? 0,
                        standardOrderDetail.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Delivery fee',
                      value: amountOf(
                        standardOrderDetail.financeBreakdown?.shippingAmount ??
                          standardOrderDetail.shippingCost ??
                          0,
                        standardOrderDetail.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Discount',
                      value: amountOf(
                        standardOrderDetail.financeBreakdown?.discountAmount ??
                          standardOrderDetail.discountAmount ??
                          0,
                        standardOrderDetail.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Buyer paid total',
                      value: amountOf(
                        standardOrderDetail.financeBreakdown?.grossAmount ??
                          standardOrderDetail.totalAmount,
                        standardOrderDetail.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Platform commission',
                      value:
                        standardOrderDetail.financeBreakdown?.commissionAmount != null
                          ? amountOf(
                              standardOrderDetail.financeBreakdown.commissionAmount,
                              standardOrderDetail.currency || 'NGN',
                            )
                          : 'Not recorded',
                    },
                    {
                      label: 'Brand net total',
                      value:
                        standardOrderDetail.financeBreakdown?.netBrandAmount != null
                          ? amountOf(
                              standardOrderDetail.financeBreakdown.netBrandAmount,
                              standardOrderDetail.currency || 'NGN',
                            )
                          : 'Pending release',
                    },
                    {
                      label: 'Escrow status',
                      value: standardOrderDetail.financeBreakdown?.escrowStatus || 'Not available',
                    },
                  ]}
                />
              </Panel>
            </div>

            <Panel title="Line items" description="Saved checkout line items for quick order verification.">
              {!standardOrderDetail.orderItems?.length ? (
                <div className="rounded-2xl border border-dashed border-black/10 px-4 py-10 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                  No line items were returned for this order.
                </div>
              ) : (
                <div className="space-y-3">
                  {standardOrderDetail.orderItems.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-black/10 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {item.nameAtPurchase || 'Order item'}
                          </div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Qty {item.quantity} • {item.selectedSize ? `Size ${item.selectedSize}` : 'No size'} • {item.selectedColor ? `Color ${item.selectedColor}` : 'No color'}
                          </div>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {amountOf(item.totalPrice, standardOrderDetail.currency || 'NGN')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Escrow release schedule" description="Milestone release values tied to this order.">
              {(standardOrderDetail.financeBreakdown?.releaseSchedule ?? []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/10 px-4 py-10 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                  No release schedule is attached to this order.
                </div>
              ) : (
                <div className="space-y-3">
                  {(standardOrderDetail.financeBreakdown?.releaseSchedule ?? []).map((stage, index) => (
                    <div key={`${stage.stage}-${index}`} className="rounded-2xl border border-black/10 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{prettify(stage.stage)}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {stage.releasedAt
                              ? `Released ${formatDate(stage.releasedAt)}`
                              : stage.eligibleAt
                                ? `Eligible ${formatDate(stage.eligibleAt)}`
                                : 'Awaiting milestone'}
                          </div>
                        </div>
                        <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                          <div>Gross {amountOf(stage.grossAmount, standardOrderDetail.currency || 'NGN')}</div>
                          <div>Commission {amountOf(stage.commissionAmount, standardOrderDetail.currency || 'NGN')}</div>
                          <div>Net {amountOf(stage.netAmount, standardOrderDetail.currency || 'NGN')}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => navigate(`/admin/orders/${standardOrderDetail.id}`)}
                className="neu-pressed-button px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Open full order workspace
              </button>
            </div>
          </div>
        ) : orderDetailKind === 'CUSTOM' && customOrderDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={orderStatusTone(customOrderDetail.status)} label={prettify(customOrderDetail.status)} />
              <Badge tone={toneFor(customOrderDetail.paymentStatus, 'payment')} label={prettify(customOrderDetail.paymentStatus)} />
              {customOrderDetail.currentProgressStage ? (
                <Badge tone="bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300" label={prettify(customOrderDetail.currentProgressStage)} />
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard
                label="Buyer total"
                value={amountOf(customOrderDetail.buyerPriceSummary.grandTotal, customOrderDetail.buyerPriceSummary.currency || 'NGN')}
                note={`Created ${formatDate(customOrderDetail.createdAt)}`}
              />
              <MetricCard
                label="Brand"
                value={customOrderDetail.source.brandName || 'Brand'}
                note={customOrderDetail.paymentReference || 'No payment reference'}
              />
              <MetricCard
                label="Payment state"
                value={prettify(customOrderDetail.paymentStatus)}
                note={customOrderDetail.currentProgressStage ? prettify(customOrderDetail.currentProgressStage) : 'No progress stage yet'}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
              <Panel title="Order snapshot" description="Core order context for finance-led custom-order review.">
                <QueueFacts queue={customOrderDetail.queue} />
                <QueuePriceDisclosure summary={customOrderDetail.buyerPriceSummary} />
                <DetailList
                  items={[
                    { label: 'Source type', value: prettify(customOrderDetail.source.type) },
                    { label: 'Source title', value: customOrderDetail.source.title || 'Custom order' },
                    { label: 'Measurement confirmed', value: formatDate(customOrderDetail.measurementConfirmedAt) },
                    { label: 'Accepted at', value: formatDate(customOrderDetail.acceptedAt) },
                    { label: 'Production deadline', value: formatDate(customOrderDetail.promisedProductionAt) },
                    { label: 'Delivery deadline', value: formatDate(customOrderDetail.promisedDeliveryAt) },
                  ]}
                />
              </Panel>

              <Panel title="Finance breakdown" description="Receipt-style custom-order price summary without leaving the finance console.">
                <DetailList
                  items={[
                    {
                      label: 'Item subtotal',
                      value: amountOf(
                        customOrderDetail.buyerPriceSummary.subtotal ?? 0,
                        customOrderDetail.buyerPriceSummary.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Delivery fee',
                      value: amountOf(
                        customOrderDetail.buyerPriceSummary.shippingFee ?? 0,
                        customOrderDetail.buyerPriceSummary.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Rush fee',
                      value: amountOf(
                        customOrderDetail.buyerPriceSummary.rushFee ?? 0,
                        customOrderDetail.buyerPriceSummary.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Fabric charge',
                      value: amountOf(
                        customOrderDetail.buyerPriceSummary.fabricCharge ?? 0,
                        customOrderDetail.buyerPriceSummary.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Buyer paid total',
                      value: amountOf(
                        customOrderDetail.buyerPriceSummary.grandTotal,
                        customOrderDetail.buyerPriceSummary.currency || 'NGN',
                      ),
                    },
                    {
                      label: 'Issues raised',
                      value: String(customOrderDetail.issues?.length ?? 0),
                    },
                    {
                      label: 'Disputes opened',
                      value: String(customOrderDetail.disputes?.length ?? 0),
                    },
                  ]}
                />
              </Panel>
            </div>

            <Panel title="Operational notes" description="Finance-adjacent lifecycle markers relevant to review.">
              <DetailList
                items={[
                  { label: 'Buyer acceptance window', value: formatDate(customOrderDetail.buyerAcceptanceWindowEndsAt) },
                  { label: 'Promised dispatch', value: formatDate(customOrderDetail.promisedDispatchAt) },
                  { label: 'Completed at', value: formatDate(customOrderDetail.completedAt) },
                  {
                    label: 'Retention hold',
                    value: customOrderDetail.retentionHoldType
                      ? `${prettify(customOrderDetail.retentionHoldType)} until ${formatDate(customOrderDetail.retentionHoldUntil)}`
                      : 'None',
                  },
                ]}
              />
            </Panel>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => navigate(`/admin/custom-orders/${customOrderDetail.id}`)}
                className="neu-pressed-button px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Open full order workspace
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={paymentDetailLoading || Boolean(paymentDetail)} onClose={closePaymentDetail} title="Payment Detail" size="xl">
        {paymentDetailLoading ? <LoaderBlock /> : paymentDetail ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <MetricCard label="Reference" value={paymentDetail.reference} note={prettify(paymentDetail.gateway)} />
              <MetricCard label="Status" value={prettify(paymentDetail.status)} note={paymentDetail.providerMode} />
              <MetricCard label="Requested amount" value={amountOf(paymentDetail.amount, paymentDetail.currency)} note={formatDate(paymentDetail.confirmedAt || paymentDetail.createdAt)} />
            </div>
            <FinancePaymentBreakdown payment={paymentDetail} />
            {canProcess && paymentDetail.providerFeeEvidencePreviewAvailable === true ? (
              <ProviderFeeEvidencePreview key={paymentDetail.reference} reference={paymentDetail.reference} />
            ) : null}
            <Panel title="Linked Objects" description="Orders or custom orders tied to this payment">
              <div className="space-y-2">
                {(paymentDetail.customOrders ?? (paymentDetail.customOrder ? [paymentDetail.customOrder] : [])).map(order => (
                  <button key={order.id} type="button" onClick={() => void openReference('CustomOrder', order.id)} className="w-full rounded-2xl border border-black/10 bg-slate-50/70 px-4 py-3 text-left dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="font-semibold text-slate-900 dark:text-white">{order.title || order.sourceTitleSnapshot || 'Custom order'}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{order.brand?.name || '—'} • {compactId(order.id)}</div>
                  </button>
                ))}
                {paymentDetail.orders.map((order) => (
                  <button key={order.id} type="button" onClick={() => void openReference('Order', order.id)} className="w-full rounded-2xl border border-black/10 bg-slate-50/70 px-4 py-3 text-left dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="font-semibold text-slate-900 dark:text-white">Standard order {compactId(order.id)}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{order.brand?.name || '—'} • {amountOf(order.totalAmount, order.currency)}</div>
                  </button>
                ))}
                {!paymentDetail.orders.length && !(paymentDetail.customOrders?.length || paymentDetail.customOrder) && <p className="text-sm text-slate-500 dark:text-slate-400">No committed orders are linked to this payment yet.</p>}
              </div>
            </Panel>
            <Panel title="Settlement Details" description="Read-only settlement snapshot, release mode, and release status for linked records.">
              {Array.isArray(paymentDetail.settlementDetails) && paymentDetail.settlementDetails.length > 0 ? (
                <div className="space-y-3">
                  {paymentDetail.settlementDetails.map((detail, index) => (
                    <PaymentSettlementCard key={`${detail.orderType}-${detail.orderId || detail.customOrderId || index}`} detail={detail} currency={paymentDetail.settlementCurrency || paymentDetail.currency} />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-black/10 px-4 py-6 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                  No settlement details were returned for this payment.
                </div>
              )}
            </Panel>
            <Panel title="Provider Snapshots" description="Recorded payment details (sensitive credentials excluded)">
              <PaymentSnapshot title="Request snapshot" value={paymentDetail.requestSnapshot} currency={paymentDetail.currency} />
              <PaymentSnapshot title="Response snapshot" value={paymentDetail.responseSnapshot} currency={paymentDetail.currency} />
              <PaymentSnapshot title="Next action" value={paymentDetail.nextAction} currency={paymentDetail.currency} />
              <PaymentSnapshot title="Bank account" value={paymentDetail.bankAccount} currency={paymentDetail.currency} />
            </Panel>
            <Panel title="Event Trail" description="Recorded payment lifecycle events">
              <div className="space-y-2">
                {paymentDetail.events.map((event) => (
                  <div key={event.id} className="rounded-2xl border border-black/10 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="font-semibold text-slate-900 dark:text-white">{event.type}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{event.source} • {formatDate(event.createdAt)}</div>
                    <div className="mt-3"><AdminPaymentEvidenceFields value={event.payload} currency={paymentDetail.currency} /></div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        ) : null}
      </Modal>

      {/* Deliberately light: the entries are already loaded, so this opens
          instantly and fetches nothing. It answers one question — what
          happened to this order, in order — and hands off to the order itself
          for anything more. */}
      <Modal
        open={Boolean(selectedTransactionGroup)}
        onClose={() => setSelectedTransactionGroup(null)}
        title="Order activity"
        size="lg"
      >
        {selectedTransactionGroup ? (
          <div className="space-y-4">
            <div className="neu-recessed-card px-4 py-3">
              <div className="text-base font-semibold text-slate-900 dark:text-white">
                {selectedTransactionGroup.title}
              </div>
              <div className="mt-1 font-mono text-[11px] uppercase tracking-wide text-slate-400">
                {prettify(selectedTransactionGroup.referenceType)} {compactId(selectedTransactionGroup.referenceId)}
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
                <div className="text-sm italic text-slate-600 dark:text-slate-300">
                  {selectedTransactionGroup.brandName || '—'}
                  <span className="not-italic text-slate-400"> · </span>
                  {selectedTransactionGroup.buyerName || '—'}
                </div>
                <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {amountOf(selectedTransactionGroup.gross, selectedTransactionGroup.currency)}
                </div>
              </div>
            </div>

            <ol className="relative space-y-3 border-l border-dashed border-black/10 pl-5 dark:border-white/10">
              {selectedTransactionGroup.items.map((item) => (
                <li key={item.id} className="relative">
                  <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-300 ring-4 ring-white dark:bg-white/30 dark:ring-zinc-950" />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <LedgerTypeChip type={item.type} />
                      <div className="mt-1 text-sm text-slate-700 dark:text-slate-200">{item.description}</div>
                      <div className="mt-0.5 text-xs text-slate-400">{formatDate(item.createdAt)}</div>
                    </div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {amountOf(item.totalAmount, item.currency)}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const group = selectedTransactionGroup;
                  setSelectedTransactionGroup(null);
                  void openReference(group.referenceType, group.referenceId);
                }}
                className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950"
              >
                Open order
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={documentDetailLoading || Boolean(selectedDocument)} onClose={() => { setSelectedDocument(null); setDocumentDetailLoading(false); }} title="Financial Document" size="lg">
        {documentDetailLoading ? <LoaderBlock /> : selectedDocument ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <MetricCard label="Document" value={selectedDocument.documentNumber} note={prettify(selectedDocument.type)} />
              <MetricCard label="Status" value={prettify(selectedDocument.status)} note={formatDate(selectedDocument.issuedAt)} />
            </div>
            {selectedDocument.type === 'BUYER_RECEIPT' && <FinancePaymentBreakdown payment={selectedDocument} />}
            <Snapshot title="Metadata" value={selectedDocument.metadataJson} />
            <Snapshot title="Stored HTML source" value={selectedDocument.contentHtml} />
          </div>
        ) : null}
      </Modal>

      <Modal open={commissionModalOpen} onClose={closeRuleModal} title={editingRule ? 'Edit Commission Rule' : 'Create Commission Rule'} size="md">
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Rule name</div><input value={commissionDraft.name} onChange={(event) => setCommissionDraft((current) => ({ ...current, name: event.target.value }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
            <UniversalSelect value={commissionDraft.scope} onChange={(value) => setCommissionDraft((current) => ({ ...current, scope: value as 'PLATFORM' | 'BRAND' }))} options={SELECTS.commissionScope} placeholder="Scope" />
            {commissionDraft.scope === 'BRAND' ? (
              <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Brand ID</div><input value={commissionDraft.brandId} onChange={(event) => setCommissionDraft((current) => ({ ...current, brandId: event.target.value }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
            ) : null}
            <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Currency</div><input value={commissionDraft.currency} onChange={(event) => setCommissionDraft((current) => ({ ...current, currency: event.target.value.toUpperCase() }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
            <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Rate %</div><input value={commissionDraft.ratePercent} onChange={(event) => setCommissionDraft((current) => ({ ...current, ratePercent: event.target.value }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
            <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Min fee</div><input value={commissionDraft.minFeeAmount} onChange={(event) => setCommissionDraft((current) => ({ ...current, minFeeAmount: event.target.value }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
            <InputShell><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Max fee</div><input value={commissionDraft.maxFeeAmount} onChange={(event) => setCommissionDraft((current) => ({ ...current, maxFeeAmount: event.target.value }))} className="mt-1 w-full bg-transparent text-sm outline-none dark:text-white" /></InputShell>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle label="Default rule" checked={commissionDraft.isDefault} onToggle={() => setCommissionDraft((current) => ({ ...current, isDefault: !current.isDefault }))} />
            <Toggle label="Active" checked={commissionDraft.isActive} onToggle={() => setCommissionDraft((current) => ({ ...current, isActive: !current.isActive }))} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeRuleModal} className="neu-pressed-button px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Cancel</button>
            <button type="button" onClick={() => void submitRule()} disabled={commissionSubmitting} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950">
              {commissionSubmitting ? 'Saving...' : editingRule ? 'Save changes' : 'Create rule'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

const Panel: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({ title, description, children }) => (
  <section className="neu-recessed-card p-4">
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
      {description ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}
    </div>
    {children}
  </section>
);

const TableWrap: React.FC<{ loading: boolean; empty: boolean; emptyMessage: string; children: React.ReactNode }> = ({ loading, empty, emptyMessage, children }) => {
  if (loading && empty) return <LoaderBlock />;
  if (empty) return <div className="rounded-2xl border border-dashed border-black/10 px-4 py-10 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">{emptyMessage}</div>;
  return <div className="overflow-x-auto scrollbar-hide">{children}</div>;
};

const LoaderBlock = () => (
  <div className="flex items-center justify-center py-16">
    <MuseLoader size={34} />
  </div>
);

const DetailList: React.FC<{ items: Array<{ label: string; value: React.ReactNode }> }> = ({ items }) => (
  <div className="divide-y divide-dashed divide-black/10 dark:divide-white/10">
    {items.map((item) => (
      <div key={item.label} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
        <span className="text-sm text-slate-500 dark:text-slate-400">{item.label}</span>
        <span className="max-w-[62%] text-right text-sm font-medium text-slate-900 dark:text-white">
          {item.value}
        </span>
      </div>
    ))}
  </div>
);

const MetricCard: React.FC<{ label: string; value: string; note: string }> = ({ label, value, note }) => (
  <div className="neu-recessed-card px-4 py-4">
    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{label}</div>
    <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{value}</div>
    <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{note}</div>
  </div>
);

const PillStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="chip-inset px-4 py-3">
    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">{label}</div>
    <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{value}</div>
  </div>
);

const Badge: React.FC<{ tone: string; label: string }> = ({ tone, label }) => (
  <span className={`chip-sm font-semibold ${tone}`}>{label}</span>
);

const InputShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-2xl border border-black/10 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">{children}</div>
);

const PaymentSnapshot: React.FC<{ title: string; value: unknown; currency: string }> = ({ title, value, currency }) => (
  <div>
    <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{title}</div>
    <div className="rounded-xl bg-slate-50/70 p-3 dark:bg-white/[0.03]"><AdminPaymentEvidenceFields value={value} currency={currency} /></div>
  </div>
);

const Snapshot: React.FC<{ title: string; value: unknown }> = ({ title, value }) => (
  <div>
    <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{title}</div>
    <pre className="overflow-x-auto rounded-2xl bg-slate-950 px-4 py-3 text-xs text-slate-100">{jsonPreview(value)}</pre>
  </div>
);

const PaymentSettlementCard: React.FC<{
  detail: AdminPaymentSettlementDetail;
  currency: string;
}> = ({ detail, currency }) => (
  <div className="neu-recessed-card px-4 py-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="font-semibold text-slate-900 dark:text-white">
          {prettify(detail.orderType)} {detail.orderId ? compactId(detail.orderId) : detail.customOrderId ? compactId(detail.customOrderId) : ''}
        </div>
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {detail.brand?.name || 'Brand'} • {prettify(detail.releaseStatus)}
        </div>
      </div>
      <Badge tone={toneFor(detail.releaseStatus, 'escrow')} label={prettify(detail.releaseStatus)} />
    </div>
    {detail.settlementAvailable === false ? <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Settlement details are not available for this order yet.</p> : <div className="mt-3 grid gap-3 md:grid-cols-2">
      <DetailList
        items={[
          { label: 'Gross amount', value: amountOf(detail.grossAmount, currency) },
          { label: 'Commission amount', value: amountOf(detail.commissionAmount, currency) },
          { label: 'Brand net amount', value: amountOf(detail.brandNetAmount, currency) },
          { label: 'Release mode', value: prettify(detail.releaseMode) },
        ]}
      />
      <DetailList
        items={[
          { label: 'Upfront release percent', value: `${Number(detail.upfrontReleasePercent || 0).toFixed(2)}%` },
          { label: 'Upfront released amount', value: amountOf(detail.upfrontReleasedAmount, currency) },
          { label: 'Final held amount', value: amountOf(detail.finalHeldAmount, currency) },
          { label: 'Snapshot id', value: detail.snapshotId || 'Not created' },
          { label: 'Settlement policy id', value: detail.settlementPolicyId || 'No policy id' },
          { label: 'Commission rule id', value: detail.commissionRuleId || 'No rule id' },
        ]}
      />
    </div>}
  </div>
);

const Toggle: React.FC<{ label: string; checked: boolean; onToggle: () => void }> = ({ label, checked, onToggle }) => (
  <button type="button" onClick={onToggle} className={`rounded-2xl border px-4 py-3 text-left transition ${checked ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10' : 'border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.03]'}`}>
    <div className="text-sm font-semibold text-slate-900 dark:text-white">{label}</div>
    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{checked ? 'Enabled' : 'Disabled'}</div>
  </button>
);

export default AdminFinancePage;

function FinancePaymentBreakdown({ payment }: { payment: Pick<AdminFinancePaymentDetail, 'paymentBreakdown' | 'currency'> }) {
  const breakdown = readPaymentBreakdown(payment.paymentBreakdown, payment.currency);
  if (!breakdown) return <p className="text-sm text-slate-500 dark:text-slate-400">Verified bank debit and processing fee are not recorded here.</p>;
  const format = (value: number | null) => value == null ? 'Not recorded' : formatPaymentMinor(value, breakdown.currency);
  return <div className="grid gap-4 sm:grid-cols-3">
    <MetricCard label="Amount before processing fee" value={format(breakdown.transactionNetMinor)} note="Covers the whole payment" />
    <MetricCard label="Buyer processing fee" value={format(breakdown.processingFeeMinor)} note="Shown only when verified" />
    <MetricCard label={breakdown.evidence === 'REVIEW' ? 'Debit under review' : 'Original bank debit'} value={format(breakdown.totalDebitedMinor)} note="Not the net after refunds" />
    {breakdown.differenceMinor != null && breakdown.differenceMinor !== 0 && (
      <MetricCard label="Reconciliation difference" value={format(breakdown.differenceMinor)} note="Review authority and ledger are unchanged" />
    )}
  </div>;
}
