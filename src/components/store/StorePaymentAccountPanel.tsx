import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import { classifyPayoutSyncError, payoutSyncOutcome, type PayoutSyncNotice } from '@/lib/payoutSyncNotice';
import { getApiSecurityIdentity, getApiSessionScope } from '@/api/httpClient';
import { PAYOUT_ACCOUNT_ANCHOR_ID } from '@/lib/payoutAccountIssue';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import UniversalSelect from '@/components/forms/UniversalSelect';
import type { RootState } from '@/store';
import {
  getStorePaymentAccount,
  listStorePaymentBanks,
  updateStorePaymentAccount,
  verifyStorePaymentAccount,
  type StorePaymentAccountResponse,
  type StorePaymentAccountSummary,
  type StorePaymentBankOption,
} from '@/api/StoreApi';
import MediaRenderer from '@/components/media/MediaRenderer';
import {
  isEmptyPhone,
  isValidPhone,
  normalizePhoneToE164,
  PHONE_INVALID_MESSAGE,
  sanitizePhoneInput,
} from '@/utils/phoneNumber';

interface StorePaymentAccountPanelProps {
  mode?: 'settings' | 'wizard';
  onStatusChange?: (account: StorePaymentAccountSummary | null) => void;
}

const STATUS_COPY: Record<string, { emoji: string; label: string; tone: string }> = {
  ACTIVE: {
    emoji: '✅',
    label: 'Payout account synced',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200',
  },
  PENDING_SYNC: {
    emoji: '⏳',
    label: 'Sync in progress',
    tone: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200',
  },
  SYNC_ERROR: {
    emoji: '⚠️',
    label: 'Sync needs attention',
    tone: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200',
  },
  PENDING_SETUP: {
    emoji: '🧾',
    label: 'Payout account required',
    tone: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200',
  },
};

function getStatusMeta(status?: string | null) {
  return STATUS_COPY[String(status || 'PENDING_SETUP').toUpperCase()] ?? STATUS_COPY.PENDING_SETUP;
}

const panelClassName =
  'rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-[#1a1a1a]';

const metaCardClassName =
  'rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-white/10 dark:bg-black/20';

const inputClassName =
  'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-black/40 dark:text-white';

const InlineSpinner: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex ${className}`} aria-hidden="true">
    <MuseLoader size={14} tone="current" />
  </span>
);

const BANK_MARK_EXCLUDED_TOKENS = new Set([
  'BANK',
  'MFB',
  'MICROFINANCE',
  'LIMITED',
  'LTD',
  'PLC',
  'NIGERIA',
]);

const BANK_LOGO_DOMAIN_RULES: Array<{ pattern: RegExp; domain: string }> = [
  { pattern: /zenith/i, domain: 'zenithbank.com' },
  { pattern: /guaranty trust|gtbank|\bgtb\b/i, domain: 'gtbank.com' },
  { pattern: /access/i, domain: 'accessbankplc.com' },
  { pattern: /united bank for africa|\buba\b/i, domain: 'ubagroup.com' },
  { pattern: /first bank|\bfbn\b/i, domain: 'firstbanknigeria.com' },
  { pattern: /fidelity/i, domain: 'fidelitybank.ng' },
  { pattern: /ecobank/i, domain: 'ecobank.com' },
  { pattern: /stanbic/i, domain: 'stanbicibtcbank.com' },
  { pattern: /union bank/i, domain: 'unionbankng.com' },
  { pattern: /wema/i, domain: 'wemabank.com' },
  { pattern: /fcmb|first city monument/i, domain: 'fcmb.com' },
  { pattern: /sterling/i, domain: 'sterling.ng' },
  { pattern: /polaris/i, domain: 'polarisbanklimited.com' },
  { pattern: /providus/i, domain: 'providusbank.com' },
  { pattern: /keystone/i, domain: 'keystonebankng.com' },
  { pattern: /jaiz/i, domain: 'jaizbankplc.com' },
  { pattern: /taaj/i, domain: 'taajbank.com' },
  { pattern: /lotus/i, domain: 'lotusbank.com' },
  { pattern: /kuda/i, domain: 'kuda.com' },
  { pattern: /opay/i, domain: 'opayweb.com' },
  { pattern: /palmpay/i, domain: 'palmpay.com' },
  { pattern: /moniepoint|teamapt/i, domain: 'moniepoint.com' },
];

const BANK_MARK_TONES: Array<{ bg: string; border: string; text: string }> = [
  {
    bg: 'bg-gradient-to-br from-emerald-100 to-green-100 dark:from-emerald-500/20 dark:to-green-500/20',
    border: 'border-emerald-300/40 dark:border-emerald-400/40',
    text: 'text-emerald-900 dark:text-emerald-100',
  },
  {
    bg: 'bg-gradient-to-br from-blue-100 to-cyan-100 dark:from-blue-500/20 dark:to-cyan-500/20',
    border: 'border-blue-300/40 dark:border-blue-400/40',
    text: 'text-blue-900 dark:text-blue-100',
  },
  {
    bg: 'bg-gradient-to-br from-amber-100 to-yellow-100 dark:from-amber-500/20 dark:to-yellow-500/20',
    border: 'border-amber-300/40 dark:border-amber-400/40',
    text: 'text-amber-900 dark:text-amber-100',
  },
  {
    bg: 'bg-gradient-to-br from-rose-100 to-pink-100 dark:from-rose-500/20 dark:to-pink-500/20',
    border: 'border-rose-300/40 dark:border-rose-400/40',
    text: 'text-rose-900 dark:text-rose-100',
  },
  {
    bg: 'bg-gradient-to-br from-violet-100 to-indigo-100 dark:from-violet-500/20 dark:to-indigo-500/20',
    border: 'border-violet-300/40 dark:border-violet-400/40',
    text: 'text-violet-900 dark:text-violet-100',
  },
  {
    bg: 'bg-gradient-to-br from-slate-100 to-gray-100 dark:from-slate-500/20 dark:to-gray-500/20',
    border: 'border-slate-300/40 dark:border-slate-400/40',
    text: 'text-slate-900 dark:text-slate-100',
  },
];

function hashText(value: string): number {
  let hash = 0;
  for (const ch of value) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return hash;
}

function resolveBankLogoUrl(bankName: string): string | null {
  const rule = BANK_LOGO_DOMAIN_RULES.find(({ pattern }) => pattern.test(bankName));
  if (!rule) return null;
  return `https://logo.clearbit.com/${rule.domain}?size=64`;
}

const BankOptionIcon: React.FC<{ bankName: string }> = ({ bankName }) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const logoUrl = useMemo(() => resolveBankLogoUrl(bankName), [bankName]);
  const tone = useMemo(
    () => BANK_MARK_TONES[hashText(bankName) % BANK_MARK_TONES.length],
    [bankName],
  );

  if (logoUrl && !logoFailed) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-white dark:border-white/20 dark:bg-white">
        <MediaRenderer
          kind="image"
          src={logoUrl}
          alt={`${bankName} logo`}
          className="h-full w-full"
          maxHeightClassName="max-h-full"
          loading="eager"
          onError={() => setLogoFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-[10px] font-bold leading-none ${tone.bg} ${tone.border} ${tone.text}`}
      aria-label={`${bankName} mark`}
      title={bankName}
    >
      {buildBankMark(bankName)}
    </span>
  );
};

function buildBankMark(bankName: string) {
  const cleanTokens = String(bankName)
    .split(/[^A-Za-z0-9]+/)
    .map((token) => token.trim().toUpperCase())
    .filter((token) => token.length > 0);

  const preferredTokens = cleanTokens.filter(
    (token) => !BANK_MARK_EXCLUDED_TOKENS.has(token),
  );
  const sourceTokens = preferredTokens.length > 0 ? preferredTokens : cleanTokens;

  const initials = sourceTokens
    .slice(0, 2)
    .map((token) => token[0] ?? '')
    .join('');

  const fallback = String(bankName)
    .replace(/[^A-Za-z0-9]+/g, '')
    .slice(0, 2)
    .toUpperCase();

  return initials || fallback || 'BK';
}

function normalizeBankDisplayName(bankName: string | null | undefined) {
  if (!bankName) return '';
  return bankName.replace(/paystack\s*/gi, '').trim() || 'Test Bank';
}

function normalizeVerificationCopy(message: string | null | undefined) {
  if (!message) return '';
  return message
    .replace(/paystack\s+test\s+bank/gi, 'Test Bank (001)')
    .replace(/paystack/gi, 'account verification');
}

function resolveUserFacingMessage(message: unknown, fallback: string) {
  const source = String(message ?? fallback).trim() || fallback;
  return normalizeVerificationCopy(source);
}

interface AccountLookupState {
  status: 'idle' | 'looking_up' | 'found' | 'expired' | 'error';
  key: string;
  message: string;
  accountName: string | null;
  bankName: string | null;
  maskedAccountNumber: string | null;
  confirmationToken: string | null;
  confirmationDeadline: number | null;
  retryable: boolean;
  synthetic: boolean;
}

const IDLE_LOOKUP: AccountLookupState = {
  status: 'idle',
  key: '',
  message: '',
  accountName: null,
  bankName: null,
  maskedAccountNumber: null,
  confirmationToken: null,
  confirmationDeadline: null,
  retryable: false,
  synthetic: false,
};

const LOOKUP_EXPIRY_SAFETY_MS = 60_000;
const LOOKUP_EXPIRED_MESSAGE =
  'This account lookup expired. Look it up again, then confirm it before saving.';

function lookupConfirmationDeadline(
  receivedAt: number,
  resolvedAt: string | null | undefined,
  expiresAt: string | null | undefined,
) {
  const issued = Date.parse(String(resolvedAt ?? ''));
  const expires = Date.parse(String(expiresAt ?? ''));
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || expires <= issued) return null;
  return receivedAt + Math.max(0, expires - issued - LOOKUP_EXPIRY_SAFETY_MS);
}

function isDailyLookupLimit(error: any, message: string) {
  const code = error?.response?.data?.code ?? error?.response?.data?.data?.code;
  return (
    Number(error?.response?.status) === 429 ||
    code === 'PAYMENT_ACCOUNT_LOOKUP_DAILY_LIMIT' ||
    /daily limit/i.test(message)
  );
}

function isDestinationConfirmationRequired(error: any) {
  const code = error?.response?.data?.code ?? error?.response?.data?.data?.code;
  return code === 'PAYMENT_DESTINATION_CONFIRMATION_REQUIRED';
}

function maskDigits(value: string) {
  const digits = value.replace(/\D+/g, '');
  if (digits.length <= 4) return digits;
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}

const OWNERSHIP_LABELS: Record<string, string> = {
  UNVERIFIED: 'Ownership not yet confirmed',
  PENDING: 'Ownership check in progress',
  VERIFIED: 'Ownership confirmed',
  FAILED: 'Ownership not confirmed',
  REVIEW_REQUIRED: 'Ownership under review',
  EXPIRED: 'Ownership check expired',
};

const NEXT_ACTION_COPY: Record<string, string> = {
  CONFIRM_ACCOUNT: 'Confirm the account details to continue.',
  COMPLETE_IDENTITY:
    'Finish identity verification so we can confirm this account belongs to you.',
  AWAIT_REVIEW: "We're reviewing this account. Payouts start once it's confirmed.",
  CHANGE_ACCOUNT:
    "We couldn't confirm this account is yours. Add an account in your name or your business's name.",
  CONTACT_SUPPORT: 'Contact support to confirm this payout account.',
};

const StorePaymentAccountPanel: React.FC<StorePaymentAccountPanelProps> = ({
  mode = 'settings',
  onStatusChange,
}) => {
  const currentUserRole = useSelector(
    (state: RootState) => state.user.profile?.role,
  );
  const isSuperAdmin = currentUserRole === 'SuperAdmin';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncNotice, setSyncNotice] = useState<PayoutSyncNotice | null>(null);
  const syncInFlight = useRef(false);
  // The result of a save appears under the form. After the verification
  // dialog closes, the page can be scrolled far from it, so bring it into view.
  const syncNoticeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!syncNotice) return;
    const node = syncNoticeRef.current;
    if (!node) return;
    if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node.focus({ preventScroll: true });
  }, [syncNotice]);
  const [syncAction, setSyncAction] = useState<'primary' | 'resync' | null>(null);
  const [accountResponse, setAccountResponse] = useState<StorePaymentAccountResponse | null>(null);
  const [banks, setBanks] = useState<StorePaymentBankOption[]>([]);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [primaryContactName, setPrimaryContactName] = useState('');
  const [primaryContactEmail, setPrimaryContactEmail] = useState('');
  const [primaryContactPhone, setPrimaryContactPhone] = useState('');
  const [bankChangeConfirmOpen, setBankChangeConfirmOpen] = useState(false);
  const [lookupState, setLookupState] = useState<AccountLookupState>(IDLE_LOOKUP);
  const [destinationConfirmed, setDestinationConfirmed] = useState(false);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const lookupRunRef = useRef(0);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const scopeKey = useSelector(
    (state: RootState) =>
      `${state.user.profile?.id ?? ''}:${state.user.profile?.activeBrandId ?? ''}`,
  );

  const sessionKey = JSON.stringify([scopeKey,getApiSecurityIdentity(),getApiSessionScope()]);
  const currentSession = useRef(sessionKey);
  currentSession.current = sessionKey;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [focused, setFocused] = useState(false);
  const requestedFocus =
    mode === 'settings' && searchParams.get('focus') === PAYOUT_ACCOUNT_ANCHOR_ID;

  useEffect(() => {
    if (!requestedFocus) return;

    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setFocused(true);

    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    setSearchParams(next, { replace: true });

    const timer = window.setTimeout(() => setFocused(false), 2600);
    return () => window.clearTimeout(timer);
    // `searchParams`/`setSearchParams` are deliberately absent: this runs on the
    // arrival, and clearing the param must not re-trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedFocus]);

  const applyLoadedPanelData = useCallback((
    nextAccount: StorePaymentAccountResponse,
    nextBanks: StorePaymentBankOption[],
    preserveDraft = false,
  ) => {
    const mergedBanksMap = new Map<string, StorePaymentBankOption>();
    for (const bank of nextBanks) {
      const key = `${bank.code}:${bank.name.toLowerCase()}`;
      if (!mergedBanksMap.has(key)) {
        mergedBanksMap.set(key, bank);
      }
    }

    if (
      nextAccount.account?.bankCode &&
      nextAccount.account?.bankName &&
      !Array.from(mergedBanksMap.values()).some(
        (bank) => bank.code === nextAccount.account?.bankCode,
      )
    ) {
      const fallbackBank = {
        id: -1,
        code: nextAccount.account.bankCode,
        name: nextAccount.account.bankName,
        currency: 'NGN',
      };
      const fallbackKey = `${fallbackBank.code}:${fallbackBank.name.toLowerCase()}`;
      mergedBanksMap.set(fallbackKey, fallbackBank);
    }

    const mergedBanks = Array.from(mergedBanksMap.values()).sort((left, right) =>
      left.name.localeCompare(right.name),
    );

    const hasLinkedAccount = Boolean(
      nextAccount.account?.bankCode && nextAccount.account?.maskedAccountNumber,
    );
    const hasTemporaryTestBank = mergedBanks.some(
      (bank) => bank.code === '001',
    );
    const defaultBankCode = hasLinkedAccount
      ? nextAccount.account?.bankCode ?? ''
      : hasTemporaryTestBank
        ? '001'
        : nextAccount.account?.bankCode ?? '';

    setAccountResponse(nextAccount);
    setBanks(mergedBanks);
    if (!preserveDraft) {
      setBankCode(defaultBankCode);
      setPrimaryContactName(
        nextAccount.account?.primaryContactName ??
          nextAccount.suggestedDefaults.primaryContactName ??
          '',
      );
      setPrimaryContactEmail(
        nextAccount.account?.primaryContactEmail ??
          nextAccount.suggestedDefaults.primaryContactEmail ??
          '',
      );
      setPrimaryContactPhone(
        nextAccount.account?.primaryContactPhone ??
          nextAccount.suggestedDefaults.primaryContactPhone ??
          '',
      );
    }
    onStatusChange?.(nextAccount.account ?? null);
  }, [onStatusChange]);

  const loadPanel = useCallback(async (silent = false, preserveDraft = false) => {
    const identity=getApiSecurityIdentity(), epoch=getApiSessionScope();
    const current=()=>currentSession.current===sessionKey && identity===getApiSecurityIdentity() && epoch===getApiSessionScope();
    if (!current()) return;
    if (!silent) {
      setLoading(true);
    }
    try {
      const [accountResult, banksResult] = await Promise.allSettled([
        getStorePaymentAccount(),
        listStorePaymentBanks(),
      ]);

      if (!current()) return;
      if (accountResult.status !== 'fulfilled') {
        throw accountResult.reason;
      }

      const nextBanks =
        banksResult.status === 'fulfilled' ? banksResult.value : [];
      applyLoadedPanelData(accountResult.value, nextBanks, preserveDraft);

      if (banksResult.status !== 'fulfilled') {
        const bankLoadMessage =
          (banksResult.reason as any)?.response?.data?.message ||
          'Unable to load settlement bank options right now';
        toast.error(resolveUserFacingMessage(bankLoadMessage, 'Unable to load settlement bank options right now'));
      }
    } catch (error: any) {
      if (current() && !preserveDraft) {
        toast.error(resolveUserFacingMessage(error?.response?.data?.message, 'Unable to load your payout account settings'));
      }
    } finally {
      if (current() && !silent) {
        setLoading(false);
      }
    }
  }, [applyLoadedPanelData, sessionKey]);

  useEffect(() => {
    let cancelled = false;
    const identity=getApiSecurityIdentity(), epoch=getApiSessionScope();
    const current=()=>!cancelled && currentSession.current===sessionKey && identity===getApiSecurityIdentity() && epoch===getApiSessionScope();

    const run = async () => {
      setLoading(true);
      try {
        const [accountResult, banksResult] = await Promise.allSettled([
          getStorePaymentAccount(),
          listStorePaymentBanks(),
        ]);
        if (!current()) return;

        if (accountResult.status !== 'fulfilled') {
          throw accountResult.reason;
        }

        const nextBanks =
          banksResult.status === 'fulfilled' ? banksResult.value : [];
        applyLoadedPanelData(accountResult.value, nextBanks);

        if (banksResult.status !== 'fulfilled') {
          const bankLoadMessage =
            (banksResult.reason as any)?.response?.data?.message ||
            'Unable to load settlement bank options right now';
          toast.error(resolveUserFacingMessage(bankLoadMessage, 'Unable to load settlement bank options right now'));
        }
      } catch (error: any) {
        if (!current()) return;
        toast.error(resolveUserFacingMessage(error?.response?.data?.message, 'Unable to load your payout account settings'));
      } finally {
        if (current()) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
    // `scopeKey` reloads the panel when the session or workspace changes.
  }, [applyLoadedPanelData, sessionKey]);

  const loadedScopeRef = useRef(sessionKey);
  useEffect(() => {
    if (loadedScopeRef.current === sessionKey) return;
    loadedScopeRef.current = sessionKey;
    setSyncNotice(null);
    setAccountResponse(null);
    setBanks([]);
    setPrimaryContactName('');
    setPrimaryContactEmail('');
    setPrimaryContactPhone('');
    syncInFlight.current=false;
    setSaving(false);
    setSyncAction(null);
    setBankChangeConfirmOpen(false);
    lookupRunRef.current += 1;
    lookupAbortRef.current?.abort();
    setAccountNumber('');
    setLookupState(IDLE_LOOKUP);
    setDestinationConfirmed(false);
  }, [sessionKey]);

  const account = accountResponse?.account ?? null;
  const statusMeta = getStatusMeta(account?.status);
  const selectedBank = banks.find((bank) => bank.code === bankCode);
  const hasTemporaryTestBankOption = banks.some((bank) => bank.code === '001');
  const hasExistingAccount = Boolean(account?.maskedAccountNumber);
  const hasCurrentLinkedAccount = Boolean(
    account?.bankName && account?.maskedAccountNumber,
  );
  const bankChanged = Boolean(
    hasExistingAccount &&
      bankCode &&
      account?.bankCode &&
      bankCode !== account.bankCode,
  );
  const accountNumberProvided = accountNumber.trim().length > 0;
  const bankDetailsDirty =
    hasExistingAccount && (bankChanged || accountNumberProvided);
  const canResyncCurrentAccount = Boolean(hasExistingAccount && (bankCode || account?.bankCode));
  const savedContactName = account?.primaryContactName ?? accountResponse?.suggestedDefaults.primaryContactName ?? '';
  const savedContactEmail = account?.primaryContactEmail ?? accountResponse?.suggestedDefaults.primaryContactEmail ?? '';
  const savedContactPhone = account?.primaryContactPhone ?? accountResponse?.suggestedDefaults.primaryContactPhone ?? '';
  const normalizedPhone = (value: string) => normalizePhoneToE164(value.trim()) ?? value.trim();
  const contactDetailsDirty = hasExistingAccount && (
    primaryContactName.trim() !== savedContactName.trim() ||
    primaryContactEmail.trim() !== savedContactEmail.trim() ||
    normalizedPhone(primaryContactPhone) !== normalizedPhone(savedContactPhone)
  );
  const accountDetailsDirty = bankDetailsDirty || contactDetailsDirty;
  const primarySyncConfig = {
    useExistingAccountNumber:
      hasExistingAccount && !bankChanged && !accountNumberProvided,
    successMessage: accountDetailsDirty
      ? 'Payout account updated'
      : 'Payout account synced',
  };
  const nextAccountSummary =
    normalizeBankDisplayName(selectedBank?.name) || bankCode || 'selected bank';

  const sectionTitle =
    mode === 'wizard' ? 'Payout account setup' : 'Payout account';
  const sectionDescription =
    mode === 'wizard'
      ? 'Connect the bank account that should receive your brand payouts.'
      : 'Manage the bank account used for your brand payouts.';
  const normalizedAccountNumber = accountNumber.trim();
  const currentLookupKey =
    bankCode && normalizedAccountNumber.length === 10
      ? `${bankCode}:${normalizedAccountNumber}`
      : '';
  const currentLookup =
    lookupState.status === 'found' && lookupState.key === currentLookupKey
      ? lookupState
      : null;
  const destinationChanging = accountNumberProvided;
  const lookedUpAccountName = currentLookup?.accountName ?? null;
  const ownership = account?.ownership ?? null;
  const syntheticAccount = account?.resolution?.status === 'SYNTHETIC' ||
    ownership?.reasonCode === 'SYNTHETIC_RESOLUTION_NOT_AUTHORITATIVE' ||
    (account?.bankCode === '001' && /test bank/i.test(account.bankName ?? ''));
  const ownershipLabel = syntheticAccount
    ? 'Ownership not verified (test account)'
    : ownership
      ? OWNERSHIP_LABELS[String(ownership.status).toUpperCase()] ?? null
      : null;
  const nextActionCopy = syntheticAccount
    ? 'Test Bank cannot verify a real account holder. Use a real bank account for ownership confirmation.'
    : ownership
      ? NEXT_ACTION_COPY[String(ownership.nextAction).toUpperCase()] ?? null
      : null;
  const payoutsBlocked =
    String(account?.payoutEligibility?.status ?? '').toUpperCase() === 'BLOCKED';
  const explicitlyEligible = account?.isReady === true && !syntheticAccount &&
    String(account?.payoutEligibility?.status ?? '').toUpperCase() === 'ELIGIBLE' &&
    String(ownership?.status ?? '').toUpperCase() === 'VERIFIED';
  // Saved and active is not enough: payouts also need an active transfer
  // recipient, which the server checks before it takes a request.
  const transfersNotReady =
    account?.status === 'ACTIVE' &&
    (!account?.transferRecipientCode || !account?.transferRecipientActive);
  const chipMeta = payoutsBlocked
    ? {
        emoji: '⏸️',
        label: 'Payouts paused',
        tone: STATUS_COPY.SYNC_ERROR.tone,
      }
    : transfersNotReady
      ? {
          emoji: '⚠️',
          label: 'Not set up for transfers yet',
          tone: STATUS_COPY.PENDING_SYNC.tone,
        }
    : account?.status === 'ACTIVE' && syntheticAccount
      ? { ...statusMeta, label: 'Test account synced' }
      : explicitlyEligible
        ? { ...statusMeta, label: 'Eligible for payouts' }
        : statusMeta;
  const primaryAction = account?.status === 'PENDING_SYNC' && !accountDetailsDirty && !accountNumberProvided
    ? 'refresh'
    : !hasExistingAccount || accountDetailsDirty
      ? 'save'
      : 'resync';
  const primaryLabel = primaryAction === 'save'
    ? (hasExistingAccount ? 'Save changes and sync' : 'Save and sync account')
    : primaryAction === 'refresh'
      ? 'Refresh status'
      : account?.status === 'SYNC_ERROR'
        ? 'Retry sync'
        : 'Resync account';
  const ownershipNeedsRefresh = !syntheticAccount && ['UNVERIFIED', 'PENDING', 'REVIEW_REQUIRED', 'UNKNOWN'].includes(String(ownership?.status ?? '').toUpperCase());
  const showSecondaryRefresh = primaryAction !== 'refresh' && (
    (!accountResponse && !loading) ||
    (hasExistingAccount && (account?.status !== 'ACTIVE' || Boolean(account?.lastSyncError) || ownershipNeedsRefresh || payoutsBlocked))
  );
  const [useModalBankMenu, setUseModalBankMenu] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 640px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(max-width: 640px)');
    const update = () => setUseModalBankMenu(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const expireLookup = useCallback((key: string) => {
    setDestinationConfirmed(false);
    setLookupState((current) =>
      current.key === key && (current.status === 'found' || current.status === 'expired')
        ? {
            ...current,
            status: 'expired',
            message: LOOKUP_EXPIRED_MESSAGE,
            confirmationToken: null,
            confirmationDeadline: null,
            retryable: true,
          }
        : current,
    );
  }, []);

  const executeSync = useCallback(async ({
    useExistingAccountNumber,
    successMessage,
    action = 'primary',
  }: {
    useExistingAccountNumber: boolean;
    successMessage: string;
    action?: 'primary' | 'resync';
  }) => {
    const identity=getApiSecurityIdentity(), epoch=getApiSessionScope();
    const current=()=>currentSession.current===sessionKey && identity===getApiSecurityIdentity() && epoch===getApiSessionScope();
    if (!current() || syncInFlight.current) return;
    if (!identity) { setSyncNotice({tone:'error',message:'Your sign-in could not be confirmed. Sign in again before saving.'}); return; }
    setSyncNotice(null);
    const resolvedBankCode = bankCode || account?.bankCode || '';
    const resolvedAccountNumber = useExistingAccountNumber
      ? undefined
      : accountNumber.trim();

    if (!resolvedBankCode) {
      toast.error('Select the settlement bank first');
      return;
    }

    if (!useExistingAccountNumber && !/^\d{10}$/.test(resolvedAccountNumber || '')) {
      toast.error('Account number must be a valid 10-digit NUBAN');
      return;
    }

    let confirmationToken: string | undefined;
    if (!useExistingAccountNumber) {
      const lookupKey = `${resolvedBankCode}:${resolvedAccountNumber}`;
      if (lookupState.status === 'expired' && lookupState.key === lookupKey) {
        toast.error(LOOKUP_EXPIRED_MESSAGE);
        return;
      }
      if (lookupState.status !== 'found' || lookupState.key !== lookupKey) {
        toast.error('Wait for the account name to load before saving');
        return;
      }
      if (
        lookupState.confirmationDeadline !== null &&
        Date.now() >= lookupState.confirmationDeadline
      ) {
        expireLookup(lookupKey);
        toast.error(LOOKUP_EXPIRED_MESSAGE);
        return;
      }
      if (!destinationConfirmed) {
        toast.error(lookupState.synthetic ? 'Confirm this test payout destination before saving' : 'Confirm this is your business payout account before saving');
        return;
      }
      confirmationToken = lookupState.confirmationToken ?? undefined;
    }

    const trimmedPhone = primaryContactPhone.trim();
    if (!isEmptyPhone(trimmedPhone) && !isValidPhone(trimmedPhone)) {
      toast.error(PHONE_INVALID_MESSAGE);
      return;
    }

    syncInFlight.current=true;
    setSaving(true);
    setSyncAction(action);
    try {
      const saved = await updateStorePaymentAccount({
        bankCode: resolvedBankCode,
        accountNumber: resolvedAccountNumber,
        primaryContactName: primaryContactName.trim() || undefined,
        primaryContactEmail: primaryContactEmail.trim() || undefined,
        primaryContactPhone: isEmptyPhone(trimmedPhone)
          ? undefined
          : (normalizePhoneToE164(trimmedPhone) ?? undefined),
        ...(confirmationToken ? { confirmationToken } : {}),
      });
      if (!current()) return;
      const outcome = payoutSyncOutcome(saved.account, successMessage);
      applyLoadedPanelData(saved, banks, !outcome.synced);
      setSyncNotice(outcome.notice);
      if (saved.account?.bankCode===resolvedBankCode && saved.account?.maskedAccountNumber && (useExistingAccountNumber || saved.account.maskedAccountNumber.endsWith((resolvedAccountNumber ?? '').slice(-4)))) {
        setAccountNumber('');
        setDestinationConfirmed(false);
      }
      if (outcome.synced) toast.success(outcome.notice.message);
    } catch (error: any) {
      if (!current()) return;
      if (!useExistingAccountNumber && isDestinationConfirmationRequired(error)) {
        expireLookup(`${resolvedBankCode}:${resolvedAccountNumber}`);
        setSyncNotice({tone:'error',message:LOOKUP_EXPIRED_MESSAGE});
      } else {
        setSyncNotice(classifyPayoutSyncError(error));
      }
      await loadPanel(true, true).catch(() => {});
    } finally {
      if (current()) { syncInFlight.current=false; setSaving(false); setSyncAction(null); }
    }
  }, [
    sessionKey,
    applyLoadedPanelData,
    banks,
    account?.bankCode,
    accountNumber,
    bankCode,
    destinationConfirmed,
    expireLookup,
    loadPanel,
    lookupState,
    primaryContactEmail,
    primaryContactName,
    primaryContactPhone,
  ]);

  const handlePrimarySave = async () => {
    if (saving) return;

    if (destinationChanging && !currentLookup) {
      toast.error(
        lookupState.status === 'looking_up'
          ? 'Wait for the account name to load before saving'
          : lookupState.status === 'expired' && lookupState.key === currentLookupKey
            ? LOOKUP_EXPIRED_MESSAGE
            : 'Enter a valid 10-digit account number and let us find the account name first',
      );
      return;
    }

    if (destinationChanging && !destinationConfirmed) {
      toast.error(currentLookup?.synthetic ? 'Confirm this test payout destination before saving' : 'Confirm this is your business payout account before saving');
      return;
    }

    if (bankChanged && !accountNumberProvided) {
      toast.error('Enter the new account number for the selected bank');
      return;
    }

    if (hasExistingAccount && bankDetailsDirty) {
      setBankChangeConfirmOpen(true);
      return;
    }

    await executeSync(primarySyncConfig);
  };

  const confirmPrimarySave = async () => {
    setBankChangeConfirmOpen(false);
    await executeSync(primarySyncConfig);
  };

  useEffect(() => {
    setDestinationConfirmed(false);

    if (!currentLookupKey) {
      setLookupState((current) => (current.status === 'idle' ? current : IDLE_LOOKUP));
      return;
    }

    const runId = lookupRunRef.current + 1;
    lookupRunRef.current = runId;
    const controller = new AbortController();
    lookupAbortRef.current = controller;
    const lookupKey = currentLookupKey;
    const lookupBankCode = bankCode;
    const lookupNumber = normalizedAccountNumber;
    const identity=getApiSecurityIdentity(), epoch=getApiSessionScope();
    const isCurrent = () => lookupRunRef.current === runId && !controller.signal.aborted && currentSession.current===sessionKey && identity===getApiSecurityIdentity() && epoch===getApiSessionScope();

    setLookupState({ ...IDLE_LOOKUP, status: 'looking_up', key: lookupKey });

    const timer = window.setTimeout(async () => {
      try {
        const result = await verifyStorePaymentAccount(
          { bankCode: lookupBankCode, accountNumber: lookupNumber },
          { signal: controller.signal },
        );
        if (!isCurrent()) return;
        const receivedAt = Date.now();

        const accountName = String(result.accountName ?? '').trim();
        if (!accountName || (result.bankCode && result.bankCode !== lookupBankCode)) {
          setLookupState({
            ...IDLE_LOOKUP,
            status: 'error',
            key: lookupKey,
            message:
              "We couldn't confirm the account name for this account. Check the number and bank, then try again.",
          });
          return;
        }

        const synthetic =
          result.resolution?.status === 'SYNTHETIC' ||
          (lookupBankCode === '001' && (!result.resolution || /test bank/i.test(result.bankName ?? '')));
        setLookupState({
          status: 'found',
          key: lookupKey,
          message: synthetic
            ? "Test bank account. It can't confirm who owns an account."
            : 'Account name found. Confirm this is your payout account.',
          accountName,
          bankName: result.bankName ?? null,
          maskedAccountNumber: result.maskedAccountNumber ?? maskDigits(lookupNumber),
          confirmationToken: result.confirmationToken ?? null,
          confirmationDeadline: lookupConfirmationDeadline(
            receivedAt,
            result.resolvedAt,
            result.confirmationExpiresAt,
          ),
          retryable: false,
          synthetic,
        });
      } catch (error: any) {
        if (!isCurrent()) return;

        const rawErrorMessage = String(
          error?.response?.data?.message ||
            "We couldn't look up this account right now. Try again shortly.",
        );
        const missingVerifyEndpoint =
          Number(error?.response?.status) === 404 &&
          rawErrorMessage.includes('Cannot POST /store/payment-account/verify');

        setLookupState({
          ...IDLE_LOOKUP,
          status: 'error',
          key: lookupKey,
          message: missingVerifyEndpoint
            ? 'Account lookup is unavailable on the running API instance. Restart the backend with the latest code and try again.'
            : normalizeVerificationCopy(rawErrorMessage),
          retryable: !missingVerifyEndpoint && !isDailyLookupLimit(error, rawErrorMessage),
        });
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      lookupRunRef.current += 1;
      controller.abort();
    };
    // Only the bank + number start a lookup; everything else is read through
    // the generation guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLookupKey, lookupAttempt, sessionKey]);

  useEffect(() => {
    if (lookupState.status !== 'found' || lookupState.confirmationDeadline === null) return;
    const key = lookupState.key;
    const remaining = lookupState.confirmationDeadline - Date.now();
    if (remaining <= 0) {
      expireLookup(key);
      return;
    }
    const timer = window.setTimeout(() => expireLookup(key), remaining);
    return () => window.clearTimeout(timer);
  }, [expireLookup, lookupState.confirmationDeadline, lookupState.key, lookupState.status]);

  const retryLookup = () => {
    if (!currentLookupKey || saving) return;
    setLookupAttempt((attempt) => attempt + 1);
  };

  return (
    <div
      id={PAYOUT_ACCOUNT_ANCHOR_ID}
      data-settings-section={mode === 'settings' ? true : undefined}
      data-settings-highlighted={mode === 'settings' && focused ? 'true' : undefined}
      ref={rootRef}
      className={`${panelClassName} space-y-6 scroll-mt-24 transition-shadow duration-500 ${
        focused
          ? 'ring-2 ring-fuchsia-400 ring-offset-2 ring-offset-white motion-safe:animate-pulse dark:ring-offset-slate-950'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          {mode === 'settings' ? <SettingsSectionHeading className="text-xl font-semibold text-gray-900 dark:text-white">{sectionTitle}</SettingsSectionHeading> : <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{sectionTitle}</h2>}
          <p className="max-w-3xl text-sm text-gray-600 dark:text-gray-400">
            {sectionDescription}
          </p>
        </div>
        <div
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${chipMeta.tone}`}
        >
          <span className="mr-1" aria-hidden="true">
            {chipMeta.emoji}
          </span>
          {chipMeta.label}
        </div>
      </div>

      {transfersNotReady && hasCurrentLinkedAccount ? (
        <div
          role="status"
          className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
        >
          <div className="font-semibold">This bank account can't receive payouts yet</div>
          <div className="mt-1 break-words">
            It is saved, but it is not set up to receive transfers. Press Resync account below to finish, then request your payout.
          </div>
        </div>
      ) : null}

      {ownershipLabel && hasCurrentLinkedAccount ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl px-4 py-3 text-sm ${
            payoutsBlocked
              ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'
              : 'bg-slate-50 text-slate-800 dark:bg-white/5 dark:text-slate-100'
          }`}
        >
          <div className="font-semibold">{ownershipLabel}</div>
          {payoutsBlocked ? (
            <div className="mt-1 break-words font-semibold">Payouts to this account are paused.</div>
          ) : null}
          {nextActionCopy ? (
            <div className="mt-1 break-words">{nextActionCopy}</div>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-100">
          <InlineSpinner className="h-4 w-4" />
          <div>
            <div className="font-semibold">Loading payout details...</div>
            <div className="text-xs text-blue-800/70 dark:text-blue-100/70">
              Bank fields are disabled until your payout profile finishes loading.
            </div>
          </div>
        </div>
      ) : null}

      {account?.lastSyncError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
          <div className="font-semibold">Sync issue</div>
          <div className="mt-1">{normalizeVerificationCopy(account.lastSyncError)}</div>
        </div>
      ) : null}

      {bankDetailsDirty ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="font-semibold">Bank details change detected</div>
          <div className="mt-1">
            Changing the settlement bank or account number can pause payout readiness until the next account verification sync succeeds.
          </div>
        </div>
      ) : null}

      <div
        className={`grid gap-4 ${
          isSuperAdmin ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2'
        }`}
      >
        <div className={metaCardClassName}>
          <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Business
          </div>
          <div className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {accountResponse?.suggestedDefaults.businessName || '—'}
          </div>
        </div>
        {hasCurrentLinkedAccount ? (
          <div className={metaCardClassName}>
            <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Current account
            </div>
            <div className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
              {`${normalizeBankDisplayName(account?.bankName) || '—'} • ${account?.maskedAccountNumber}`}
            </div>
            {account?.accountName ? (
              <div className="mt-1 break-words text-xs text-gray-500 dark:text-gray-400">
                {syntheticAccount ? 'Test account placeholder name' : 'Name on account'}: {account.accountName}
              </div>
            ) : null}
          </div>
        ) : null}
        {isSuperAdmin ? (
          <div className={metaCardClassName}>
            <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Subaccount
            </div>
            <div className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
              {account?.subaccountCode || 'Not synced yet'}
            </div>
            {account?.subaccountId ? (
              <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                ID: {account.subaccountId}
              </div>
            ) : null}
          </div>
        ) : null}
        {isSuperAdmin ? (
          <div className={metaCardClassName}>
            <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Transfer recipient
            </div>
            <div className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
              {account?.transferRecipientCode || 'Not synced yet'}
            </div>
            {account?.transferRecipientId ? (
              <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                ID: {account.transferRecipientId}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="text-sm text-gray-600 dark:text-gray-300">
        Saving payout details requires an extra identity check. If this is your first time,
        ARU will guide you through setting up a passkey or authenticator app.{' '}
        <Link to="/settings/mfa-recovery" className="rounded-sm font-semibold text-[color:var(--brand-primary-strong)] underline underline-offset-2 hover:text-[color:var(--brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-primary)] dark:text-[color:var(--brand-primary)]">
          Need help recovering verification access?
        </Link>
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 origin-top scale-[0.92] sm:scale-100">
          <UniversalSelect
            label="Settlement bank"
            value={bankCode}
            onChange={setBankCode}
            options={banks.map((bank) => ({
              value: bank.code,
              label: normalizeBankDisplayName(bank.name),
              description: `${bank.currency} • ${bank.code}`,
              icon: <BankOptionIcon bankName={bank.name} />,
            }))}
            placeholder={loading ? 'Loading banks...' : 'Choose a bank'}
            searchable
            searchPlaceholder="Search bank name or code"
            emptyMessage="No banks match your search"
            selectedAllowWrap
            optionCompact
            optionAllowWrap
            menuLayer={useModalBankMenu ? 'modal' : 'dropdown'}
            disabled={loading || saving}
          />
        </div>
        {hasTemporaryTestBankOption && bankCode === '001' && !currentLookup ? (
          <div className="md:col-span-2 rounded-lg bg-[color:var(--surface-muted)] px-3 py-2 text-xs text-[color:var(--text-secondary)]">
            Test Bank (001) is a sandbox option for development verification.
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="payout-account-number" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Account number
          </label>
          <input
            id="payout-account-number"
            type="text"
            value={accountNumber}
            onChange={(event) =>
              setAccountNumber(event.target.value.replace(/\D+/g, '').slice(0, 10))
            }
            inputMode="numeric"
            placeholder={hasExistingAccount ? 'Leave blank to reuse saved account' : '10 digits'}
            disabled={loading || saving}
            className={inputClassName}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {bankChanged ? 'Enter the number for the new bank.' : hasExistingAccount ? 'Leave blank to resync the saved account.' : '10-digit NUBAN'}
          </p>
          <div role="status" aria-live="polite" className="space-y-1.5">
            {lookupState.status === 'looking_up' && lookupState.key === currentLookupKey ? (
              <div className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                <InlineSpinner />
                Looking up the account name...
              </div>
            ) : null}
            {lookupState.status === 'expired' && lookupState.key === currentLookupKey ? (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div className="font-semibold">Lookup expired</div>
                <div className="break-words">
                  {lookupState.accountName
                    ? `${lookupState.synthetic ? 'Test placeholder: ' : ''}${lookupState.accountName} • ${lookupState.maskedAccountNumber ?? ''}. ${lookupState.message}`
                    : lookupState.message}
                </div>
                <button
                  type="button"
                  onClick={retryLookup}
                  disabled={saving}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-500/40 dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-500/10"
                >
                  Look up again
                </button>
              </div>
            ) : null}
            {lookupState.status === 'error' && lookupState.key === currentLookupKey ? (
              <div className="space-y-2">
                <p className="break-words text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {lookupState.message}
                </p>
                {lookupState.retryable ? (
                  <button
                    type="button"
                    onClick={retryLookup}
                    disabled={saving}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-transparent dark:text-gray-100 dark:hover:bg-white/5"
                  >
                    Try the lookup again
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {currentLookup ? (
          <div className="space-y-3 md:col-span-2">
            <div className={metaCardClassName}>
              <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {currentLookup.synthetic ? 'Sandbox result · ownership not verified' : 'Account name found · ownership not verified'}
              </div>
              <div className="mt-1 break-words text-sm font-semibold text-gray-900 dark:text-white">
                {lookedUpAccountName}
              </div>
              <div className="mt-1 break-words text-xs text-gray-500 dark:text-gray-400">
                {`${normalizeBankDisplayName(currentLookup.bankName ?? selectedBank?.name) || '—'} • ${currentLookup.maskedAccountNumber ?? ''}`}
              </div>
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl px-1 py-2 text-sm font-semibold text-gray-900 dark:text-white">
              <input
                type="checkbox"
                checked={destinationConfirmed}
                onChange={(event) => setDestinationConfirmed(event.target.checked)}
                disabled={loading || saving}
                className="mt-0.5 h-5 w-5 shrink-0 accent-brand-primary"
              />
              <span className="break-words">
                {currentLookup.synthetic ? 'I confirm this test destination' : 'This is my business payout account'}
                <span className="mt-0.5 block text-xs font-normal text-gray-600 dark:text-gray-400">
                  {currentLookup.synthetic
                    ? 'For testing only.'
                    : 'Ownership is checked separately before payouts.'}
                </span>
              </span>
            </label>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Primary contact name
          </label>
          <input
            type="text"
            value={primaryContactName}
            onChange={(event) => setPrimaryContactName(event.target.value)}
            disabled={loading || saving}
            className={inputClassName}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Primary contact email
          </label>
          <input
            type="email"
            value={primaryContactEmail}
            onChange={(event) => setPrimaryContactEmail(event.target.value)}
            disabled={loading || saving}
            className={inputClassName}
          />
        </div>

        <div className="space-y-1.5 md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Primary contact phone
          </label>
          <input
            type="tel"
            value={primaryContactPhone}
            onChange={(event) =>
              setPrimaryContactPhone(sanitizePhoneInput(event.target.value))
            }
            disabled={loading || saving}
            className={inputClassName}
            placeholder="080XXXXXXXX or +234..."
          />
        </div>
      </div>

      {syncNotice && <div ref={syncNoticeRef} tabIndex={-1} role={syncNotice.tone === 'error' ? 'alert' : 'status'} className="rounded-xl px-3 py-2 text-sm break-words bg-[color:var(--surface-muted)] text-[color:var(--text-primary)]">
        <p>{syncNotice.message}</p>
        {syncNotice.security && <Link to="/settings?tab=account-security" className="inline-flex min-h-11 items-center font-semibold underline">Open Password &amp; security</Link>}
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (primaryAction === 'save') void handlePrimarySave();
            else if (primaryAction === 'refresh') void loadPanel();
            else void executeSync({
              useExistingAccountNumber: true,
              successMessage: 'Current payout account resynced',
              action: 'resync',
            });
          }}
          disabled={loading || saving || (primaryAction === 'resync' && !canResyncCurrentAccount)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving || loading ? <InlineSpinner /> : null}
          {syncAction === 'primary' ? 'Syncing account...' : syncAction === 'resync' ? 'Resyncing...' : loading ? 'Refreshing...' : primaryLabel}
        </button>
        {showSecondaryRefresh && (
          <button
            type="button"
            onClick={() => void loadPanel(false, accountDetailsDirty)}
            disabled={loading || saving}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[color:var(--brand-primary-strong)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-primary)] disabled:opacity-60 dark:text-[color:var(--brand-primary)]"
          >
            Refresh status
          </button>
        )}
      </div>

      <ConfirmDialog
        open={bankChangeConfirmOpen}
        title="Confirm payout account change"
        message={`Changing the payout bank or account number will resync ${nextAccountSummary} through account verification and update the recipient used for future payouts. Continue with this change?`}
        confirmText="Save and sync"
        cancelText="Go back"
        isLoading={saving}
        onConfirm={() => void confirmPrimarySave()}
        onCancel={() => setBankChangeConfirmOpen(false)}
      />
    </div>
  );
};

export default StorePaymentAccountPanel;
