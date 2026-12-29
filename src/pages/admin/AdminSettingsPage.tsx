import Switch from '@/components/ui/Switch';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { adminSlaApi, adminFeatureFlagsApi, adminEmailChangeApi, type AdminEmailChangeRequest } from '@/api/AdminApi';
import { configApi, type UploadLimits } from '@/api/ConfigApi';
import type { AdminSlaConfig, FeatureFlag } from '@/types/admin';
import { toast } from 'sonner';
import { unwrapApiResponse } from '@/types/auth';
import { useUploadLimits } from '@/context/UploadLimitsContext';
import UniversalSelect from '@/components/forms/UniversalSelect';
import type { RootState } from '@/store';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

type SavePhase = 'saving' | 'saved' | 'failed';
type SaveScope = 'uploads' | 'dashboard' | 'messaging' | 'reviews';

function SaveFeedback({ phase, dirty }: { phase?: SavePhase; dirty?: boolean }) {
  const message = phase === 'saving' ? 'Saving…'
    : phase === 'failed' ? (dirty ? 'Save failed. Changes are still unsaved.' : 'Save failed.')
    : dirty ? 'Unsaved changes'
    : phase === 'saved' ? 'Saved'
    : '';
  return <p role="status" className="min-h-4 text-xs text-gray-600 dark:text-gray-300">{message}</p>;
}

type Tab = 'sla' | 'flags' | 'uploads' | 'dashboard' | 'messaging' | 'reviews' | 'email-changes';

const UPLOAD_KEY_LABELS: Record<string, { label: string; hint: string }> = {
  'upload.maxSize.profileImage': { label: 'Profile Image', hint: 'User avatar / profile picture' },
  'upload.maxSize.bannerImage': { label: 'Banner Image', hint: 'Profile / brand banner' },
  'upload.maxSize.postImage': { label: 'Post Image', hint: 'Collection & design images' },
  'upload.maxSize.postVideo': { label: 'Post Video', hint: 'Design & collection videos' },
  'upload.maxSize.reviewImage': { label: 'Review Image', hint: 'Product review photos' },
  'upload.maxSize.reviewVideo': { label: 'Review Video', hint: 'Product review videos' },
  'upload.maxSize.document': { label: 'Document', hint: 'PDFs and office documents' },
  'upload.maxSize.brandVerification': { label: 'Brand Verification', hint: 'Verification documents' },
  'upload.maxSize.messageImage': { label: 'Message Image', hint: 'Chat/message image attachments' },
  'upload.maxSize.messageDocument': { label: 'Message Document', hint: 'Chat/message PDF attachments' },
  'upload.maxSize.productMedia': { label: 'Product Media', hint: 'Product images from store' },
  'upload.maxSize.collectionBulk': { label: 'Collection Bulk Upload', hint: 'CSV bulk upload file' },
};

type SizeUnit = 'KB' | 'MB' | 'GB';
const UNIT_BYTES: Record<SizeUnit, number> = { KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 };
const UNITS: SizeUnit[] = ['KB', 'MB', 'GB'];
const UNIT_OPTIONS = UNITS.map((u) => ({ value: u, label: u }));
const REVIEW_FLAG_KEYS = [
  'reviews.capture.enabled',
  'reviews.prompt.afterCompletion.enabled',
  'reviews.publicDisplay.product.enabled',
  'reviews.publicDisplay.brand.enabled',
  'reviews.publicDisplay.collection.enabled',
  'reviews.publicDisplay.design.enabled',
  'reviews.moderation.required',
];
const REVIEW_FLAG_LABELS: Record<string, { label: string; hint: string }> = {
  'reviews.capture.enabled': { label: 'Review capture', hint: 'Allows buyers to submit, edit, and delete lifecycle reviews.' },
  'reviews.prompt.afterCompletion.enabled': { label: 'Prompt after completion', hint: 'Creates optional prompts after completed standard/custom orders.' },
  'reviews.publicDisplay.product.enabled': { label: 'Public product reviews', hint: 'Shows verified product review lists and summaries.' },
  'reviews.publicDisplay.brand.enabled': { label: 'Public brand reviews', hint: 'Shows brand Reviews tab summaries and lists.' },
  'reviews.publicDisplay.collection.enabled': { label: 'Public collection reviews', hint: 'Off by default; keep hidden unless explicitly enabled.' },
  'reviews.publicDisplay.design.enabled': { label: 'Public design reviews', hint: 'Off by default; keep hidden unless explicitly enabled.' },
  'reviews.moderation.required': { label: 'Moderation required', hint: 'New reviews enter pending moderation before public display.' },
};
const REVIEW_EDIT_WINDOW_KEY = 'reviews.editWindowHours';

const KNOWN_FLAG_LABELS: Record<string, { label: string; hint: string }> = {
  ...REVIEW_FLAG_LABELS,
  'feature.marketplace.enabled': { label: 'Marketplace', hint: 'Enable the public marketplace for buyers' },
  'feature.customOrders.enabled': { label: 'Custom Orders', hint: 'Allow buyers to request custom orders from brands' },
  'feature.brandVerification.enabled': { label: 'Brand Verification', hint: 'Require brands to verify their identity before selling' },
  'feature.analytics.enabled': { label: 'Analytics Dashboard', hint: 'Show the analytics tab in the brand studio' },
  'feature.finance.enabled': { label: 'Finance Dashboard', hint: 'Show the finance tab in the brand studio' },
  'messaging.enabled': { label: 'Messaging', hint: 'Enable the in-app messaging system globally' },
};

const humanizeFlagKey = (key: string): { label: string; hint?: string } => {
  if (KNOWN_FLAG_LABELS[key]) return KNOWN_FLAG_LABELS[key];
  const label = key
    .split('.')
    .map((part) => part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^(.)/, (c) => c.toUpperCase()))
    .join(' › ');
  return { label };
};

const bestUnit = (bytes: number): SizeUnit => {
  if (bytes >= UNIT_BYTES.GB && bytes % UNIT_BYTES.GB === 0) return 'GB';
  if (bytes >= UNIT_BYTES.MB && bytes % UNIT_BYTES.MB === 0) return 'MB';
  if (bytes >= UNIT_BYTES.MB) return 'MB';
  return 'KB';
};

const bytesToUnit = (bytes: number, unit: SizeUnit) => bytes / UNIT_BYTES[unit];
const unitToBytes = (value: number, unit: SizeUnit) => Math.round(value * UNIT_BYTES[unit]);

const formatBytes = (bytes: number, unit: SizeUnit) => {
  const v = bytesToUnit(bytes, unit);
  return `${v % 1 === 0 ? v : v.toFixed(2)} ${unit}`;
};

const AdminSettingsPage: React.FC = () => {
  const profile = useSelector((state: RootState) => state.user.profile);
  const isSuperAdmin = profile?.role === 'SuperAdmin';

  const [slaConfigs, setSlaConfigs] = useState<AdminSlaConfig[]>([]);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>([]);
  const [uploadLimits, setUploadLimits] = useState<UploadLimits>({});
  const [systemConfig, setSystemConfig] = useState<Record<string, string>>({});
  const [editedLimits, setEditedLimits] = useState<Record<string, string>>({});
  const [editedUnits, setEditedUnits] = useState<Record<string, SizeUnit>>({});
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<Partial<Record<SaveScope, SavePhase>>>({});
  const [flagStatus, setFlagStatus] = useState<Record<string, SavePhase>>({});
  const pendingFlags = useRef(new Set<string>());
  const reportSave = (scope: SaveScope, phase: SavePhase) => setSaveStatus((prev) => ({ ...prev, [scope]: phase }));
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('sla');
  const { refresh: refreshGlobalLimits } = useUploadLimits();

  const [emailChangeRequests, setEmailChangeRequests] = useState<AdminEmailChangeRequest[]>([]);
  const [emailChangeTotal, setEmailChangeTotal] = useState(0);
  const [emailChangeLoading, setEmailChangeLoading] = useState(false);
  const [rejectDialog, setRejectDialog] = useState<{ id: string; email: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [slaRes, flagsRes, limitsData, configEntries] = await Promise.all([
        adminSlaApi.list(),
        adminFeatureFlagsApi.list(),
        configApi.getAdminUploadLimits(),
        configApi.listSystemConfig(),
      ]);
      const slaPayload = unwrapApiResponse<AdminSlaConfig[] | { items?: AdminSlaConfig[] }>(slaRes.data as any);
      const flagsPayload = unwrapApiResponse<FeatureFlag[] | { items?: FeatureFlag[] }>(flagsRes.data as any);
      const configMap = Object.fromEntries((configEntries ?? []).map((entry) => [entry.key, entry.value]));
      setSlaConfigs(Array.isArray(slaPayload) ? slaPayload : (slaPayload?.items ?? []));
      setFeatureFlags((Array.isArray(flagsPayload) ? flagsPayload : (flagsPayload?.items ?? [])).map((flag) => ({
        ...flag,
        enabled: (flag as FeatureFlag & { isEnabled?: boolean }).isEnabled ?? flag.enabled,
      })));
      setUploadLimits(limitsData);
      setSystemConfig(configMap);
      setReviewConfigDraft(configMap[REVIEW_EDIT_WINDOW_KEY] ?? '24');

      const initialValues: Record<string, string> = {};
      const initialUnits: Record<string, SizeUnit> = {};
      for (const [key, val] of Object.entries(limitsData)) {
        const unit = bestUnit(val);
        initialUnits[key] = unit;
        initialValues[key] = String(bytesToUnit(val, unit));
      }
      setEditedLimits(initialValues);
      setEditedUnits(initialUnits);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleToggleFlag = async (flag: FeatureFlag, isEnabled: boolean) => {
    if (pendingFlags.current.has(flag.id)) return;
    pendingFlags.current.add(flag.id);
    const mark = (phase: SavePhase) => setFlagStatus((prev) => ({ ...prev, [flag.id]: phase }));
    mark('saving');
    try {
      const response = await adminFeatureFlagsApi.toggle(flag.id, isEnabled);
      const updated = unwrapApiResponse<{ id?: string; isEnabled?: boolean }>(response.data);
      if (updated?.id !== flag.id || updated.isEnabled !== isEnabled) {
        throw new Error('The server did not confirm the requested feature flag state.');
      }
      setFeatureFlags((prev) => prev.map((item) => item.id === flag.id ? { ...item, enabled: isEnabled } : item));
      mark('saved');
    } catch (err: any) {
      mark('failed');
      toast.error(err?.response?.data?.message || 'Failed to save feature flag');
    } finally {
      pendingFlags.current.delete(flag.id);
    }
  };

  const hasUploadChanges = Object.keys(editedLimits).some((key) => {
    const currentBytes = uploadLimits[key] ?? 0;
    const unit = editedUnits[key] ?? 'MB';
    const editedVal = Number(editedLimits[key]);
    if (!Number.isFinite(editedVal)) return false;
    const editedBytes = unitToBytes(editedVal, unit);
    return Math.abs(editedBytes - currentBytes) > 1;
  });

  const handleSaveUploadLimits = async () => {
    const entries: { key: string; value: string }[] = [];
    for (const [key, valStr] of Object.entries(editedLimits)) {
      const val = Number(valStr);
      const unit = editedUnits[key] ?? 'MB';
      if (!Number.isFinite(val) || val <= 0) {
        toast.error(`Invalid value for ${UPLOAD_KEY_LABELS[key]?.label || key}`);
        return;
      }
      const currentBytes = uploadLimits[key] ?? 0;
      const newBytes = unitToBytes(val, unit);
      if (Math.abs(newBytes - currentBytes) > 1) {
        entries.push({ key, value: String(newBytes) });
      }
    }

    if (entries.length === 0) {
      toast.info('No changes to save');
      return;
    }

    reportSave('uploads', 'saving');
    try {
      await configApi.bulkUpdateConfig(entries);
      toast.success(`${entries.length} upload limit${entries.length > 1 ? 's' : ''} updated`);
      setUploadLimits((prev) => ({ ...prev, ...Object.fromEntries(entries.map(({ key, value }) => [key, Number(value)])) }));
      reportSave('uploads', 'saved');
      void refreshGlobalLimits().catch(() => toast.error('Limits saved, but the upload screen could not refresh.'));
    } catch (err: any) {
      reportSave('uploads', 'failed');
      toast.error(err?.response?.data?.message || 'Failed to save upload limits');

    }
  };

  const TABS: { value: Tab; label: string }[] = [
    { value: 'sla', label: 'SLA Config' },
    { value: 'flags', label: 'Feature Flags' },
    { value: 'uploads', label: 'Upload Limits' },
    { value: 'dashboard', label: 'Dashboard' },
    { value: 'messaging', label: 'Messaging Rules' },
    { value: 'reviews', label: 'Review Rules' },
    ...(isSuperAdmin ? [{ value: 'email-changes' as Tab, label: `Email Changes${emailChangeTotal > 0 ? ` (${emailChangeTotal})` : ''}` }] : []),
  ];

  const showDailySignupCount = (systemConfig['admin.dashboard.showDailySignupCount'] ?? 'true') === 'true';

  const MESSAGING_RULES: { key: string; label: string; hint: string; type: 'toggle' | 'hours' }[] = [
    { key: 'messaging.brandToBrand.enabled', label: 'Brand-to-brand messaging', hint: 'Allow brand accounts to initiate direct conversations with other brands', type: 'toggle' },
    { key: 'messaging.autoHide.unverifiedUsers', label: 'Hide messages from unverified users', hint: 'Automatically hide messages sent by users who have not verified their account', type: 'toggle' },
    { key: 'messaging.autoHide.unverifiedUsersDelayHours', label: 'Delay before hiding (hours)', hint: 'Hide messages from unverified users after this many hours', type: 'hours' },
    { key: 'messaging.autoHide.incompleteStoreSetup', label: 'Hide messages from brands without store setup', hint: 'Automatically hide messages from brands that have not completed their store setup', type: 'toggle' },
    { key: 'messaging.autoHide.incompleteStoreSetupDelayHours', label: 'Delay before hiding (hours)', hint: 'Hide messages from incomplete-setup brands after this many hours', type: 'hours' },
    { key: 'messaging.autoHide.newAccounts', label: 'Hide messages from new accounts', hint: 'Automatically hide messages from accounts less than N hours old', type: 'toggle' },
    { key: 'messaging.autoHide.newAccountsDelayHours', label: 'New account age threshold (hours)', hint: 'Accounts younger than this are considered "new"', type: 'hours' },
  ];

  const [messagingDirty, setMessagingDirty] = useState<Record<string, string>>({});
  const [reviewConfigDraft, setReviewConfigDraft] = useState('');

  const getMessagingVal = (key: string) => messagingDirty[key] ?? systemConfig[key] ?? '';
  const setMessagingVal = (key: string, val: string) => setMessagingDirty((prev) => ({ ...prev, [key]: val }));
  const hasMessagingChanges = Object.keys(messagingDirty).some((k) => messagingDirty[k] !== (systemConfig[k] ?? ''));

  const handleSaveMessagingRules = async () => {
    const entries = Object.entries(messagingDirty)
      .filter(([k, v]) => v !== (systemConfig[k] ?? ''))
      .map(([key, value]) => ({ key, value }));
    if (entries.length === 0) return;
    reportSave('messaging', 'saving');
    try {
      await configApi.bulkUpdateConfig(entries);
      toast.success('Messaging rules saved');
      setMessagingDirty({});
      setSystemConfig((prev) => ({ ...prev, ...Object.fromEntries(entries.map(({ key, value }) => [key, value])) }));
      reportSave('messaging', 'saved');
    } catch (err: any) {
      reportSave('messaging', 'failed');
      toast.error(err?.response?.data?.message || 'Failed to save messaging rules');

    }
  };

  const reviewFlags = featureFlags.filter((flag) => REVIEW_FLAG_KEYS.includes(flag.key));
  const hasReviewEditWindowChange = reviewConfigDraft !== (systemConfig[REVIEW_EDIT_WINDOW_KEY] ?? '24');

  const handleSaveReviewRules = async () => {
    const editWindow = Number(reviewConfigDraft);
    if (!Number.isInteger(editWindow) || editWindow < 1 || editWindow > 168) {
      toast.error('Review edit window must be a whole number from 1 to 168 hours');
      return;
    }

    if (!hasReviewEditWindowChange) {
      toast.info('No review rule changes to save');
      return;
    }

    reportSave('reviews', 'saving');
    try {
      await configApi.bulkUpdateConfig([
        {
          key: REVIEW_EDIT_WINDOW_KEY,
          value: String(editWindow),
        },
      ]);
      setSystemConfig((prev) => ({ ...prev, [REVIEW_EDIT_WINDOW_KEY]: String(editWindow) }));
      setReviewConfigDraft(String(editWindow));
      reportSave('reviews', 'saved');
      toast.success('Review edit window saved');
    } catch (err: any) {
      reportSave('reviews', 'failed');
      toast.error(err?.response?.data?.message || 'Failed to save review rules');

    }
  };

  const fetchEmailChangeRequests = useCallback(async () => {
    if (!isSuperAdmin) return;
    setEmailChangeLoading(true);
    try {
      const res = await adminEmailChangeApi.listRequests({ page: 1, limit: 50 });
      const payload = res.data;
      setEmailChangeRequests(payload?.items ?? []);
      setEmailChangeTotal(payload?.total ?? 0);
    } catch {
      // silent — show empty state
    } finally {
      setEmailChangeLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (tab === 'email-changes') {
      void fetchEmailChangeRequests();
    }
  }, [tab, fetchEmailChangeRequests]);

  const handleApproveEmailChange = async (id: string) => {
    setReviewBusyId(id);
    try {
      await adminEmailChangeApi.approveRequest(id);
      toast.success('Email change approved');
      void fetchEmailChangeRequests();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to approve');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleRejectEmailChange = async () => {
    if (!rejectDialog) return;
    setReviewBusyId(rejectDialog.id);
    try {
      await adminEmailChangeApi.rejectRequest(rejectDialog.id, rejectReason);
      toast.success('Email change rejected');
      setRejectDialog(null);
      setRejectReason('');
      void fetchEmailChangeRequests();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to reject');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleToggleDailySignupCount = async () => {
    if (saveStatus.dashboard === 'saving') return;
    reportSave('dashboard', 'saving');
    try {
      const next = !showDailySignupCount;
      await configApi.bulkUpdateConfig([
        {
          key: 'admin.dashboard.showDailySignupCount',
          value: next ? 'true' : 'false',
        },
      ]);
      setSystemConfig((prev) => ({
        ...prev,
        'admin.dashboard.showDailySignupCount': next ? 'true' : 'false',
      }));
      reportSave('dashboard', 'saved');
      toast.success(`Daily signup card ${next ? 'enabled' : 'hidden'}.`);
    } catch (err: any) {
      reportSave('dashboard', 'failed');
      toast.error(err?.response?.data?.message || 'Failed to update dashboard setting');

    }
  };

  return (
    <div className="space-y-6">
      <AdminBreadcrumb segments={[{ label: 'Settings' }]} />
      <AdminPageHeader title="Settings" />

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`rounded-lg px-4 py-2 text-sm transition ${tab === t.value ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="text-sm text-red-500">{error}</div>}

      {loading ? (
        <div className="text-sm text-gray-500">Loading...</div>
      ) : tab === 'sla' ? (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">SLA Configurations</h2>
          {slaConfigs.length === 0 ? (
            <div className="text-sm text-gray-500">No response targets are set.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500 dark:border-gray-700">
                    <th className="px-3 py-3">Area</th>
                    <th className="px-3 py-3">Target Hours</th>
                    <th className="px-3 py-3">Active</th>
                    <th className="px-3 py-3">Created By</th>
                    <th className="px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {slaConfigs.map((config) => (
                    <tr key={config.id} className="border-b border-gray-100 dark:border-gray-800">
                      <td className="px-3 py-2.5 font-medium">{config.area}</td>
                      <td className="px-3 py-2.5">{config.targetHours}h</td>
                      <td className="px-3 py-2.5">{config.isActive ? 'Yes' : 'No'}</td>
                      <td className="px-3 py-2.5 text-gray-500">{config.createdBy?.email ?? '—'}</td>
                      <td className="px-3 py-2.5">
                        <button type="button" className="text-xs text-calm-text hover:underline">
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'flags' ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Feature Flags</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Toggle features on or off across the platform. Changes take effect immediately.
            </p>
          </div>
          {featureFlags.length === 0 ? (
            <div className="text-sm text-gray-500">No feature flags defined.</div>
          ) : (
            <div className="space-y-2">
              {featureFlags.map((flag) => {
                const info = humanizeFlagKey(flag.key);
                return (
                  <div
                    key={flag.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div>
                      <div id={'admin-setting-' + flag.id} className="text-sm font-medium text-gray-900 dark:text-white">{info.label}</div>
                      {(info.hint || flag.description) && (
                        <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                          {info.hint || flag.description}
                        </div>
                      )}
                    </div>
                    <div>
                      <Switch checked={flag.enabled} onChange={(next) => void handleToggleFlag(flag, next)} busy={flagStatus[flag.id] === 'saving'}
                        labelledBy={'admin-setting-' + flag.id} showState />
                      <SaveFeedback phase={flagStatus[flag.id]} />
                    </div>
                 </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'dashboard' ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Dashboard Visibility</h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Control whether system admins see the daily user signup count card on the admin dashboard.
            </p>
          </div>
          <div className="rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div id="admin-daily-signup-count" className="text-sm font-medium text-gray-900 dark:text-white">Daily signup count</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {showDailySignupCount ? 'Visible on admin dashboard' : 'Hidden from admin dashboard'}
                </div>
              </div>
              <div><Switch checked={showDailySignupCount} onChange={() => void handleToggleDailySignupCount()}
                busy={saveStatus.dashboard === 'saving'} labelledBy="admin-daily-signup-count" showState />
                <SaveFeedback phase={saveStatus.dashboard} /></div>
            </div>
          </div>
        </div>
      ) : tab === 'messaging' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Auto-Hide Message Rules</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Configure global rules that automatically hide messages matching certain criteria. These rules are
                evaluated by the backend after you save the rules.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveMessagingRules}
              disabled={!hasMessagingChanges || saveStatus.messaging === 'saving'}
              className="shrink-0 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saveStatus.messaging === 'saving' ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
          <SaveFeedback phase={saveStatus.messaging} dirty={hasMessagingChanges} />

          <div className="space-y-3">
            {MESSAGING_RULES.map((rule) => {
              const val = getMessagingVal(rule.key);
              if (rule.type === 'toggle') {
                const isEnabled = val === 'true';
                return (
                  <div key={rule.key} className="rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div id={`rule-${rule.key}`} className="text-sm font-medium text-gray-900 dark:text-white">{rule.label}</div>
                        <div id={`rule-hint-${rule.key}`} className="text-[11px] text-gray-500 dark:text-gray-400">{rule.hint}</div>
                      </div>
                      <Switch checked={isEnabled} onChange={(next) => setMessagingVal(rule.key, String(next))}
                        labelledBy={`rule-${rule.key}`} describedBy={`rule-hint-${rule.key}`}
                        disabled={saveStatus.messaging === 'saving'} />
                    </div>
                  </div>
                );
              }
              return (
                <div key={rule.key} className="rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div id={`rule-${rule.key}`} className="text-sm font-medium text-gray-900 dark:text-white">{rule.label}</div>
                      <div id={`rule-hint-${rule.key}`} className="text-[11px] text-gray-500 dark:text-gray-400">{rule.hint}</div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      disabled={saveStatus.messaging === 'saving'}
                      value={val || '24'}
                      onChange={(e) => setMessagingVal(rule.key, e.target.value)}
                      className="w-20 shrink-0 rounded-lg border border-gray-200/60 bg-white px-2.5 py-1.5 text-right font-mono text-sm outline-none focus:ring-1 focus:ring-focus/50 dark:border-white/10 dark:bg-white/5"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === 'reviews' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Review Lifecycle Rules</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Control review capture, public display, moderation, and the buyer edit window. Collection and design
                public review display should stay off unless the product decision changes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveReviewRules}
              disabled={!hasReviewEditWindowChange || saveStatus.reviews === 'saving'}
              className="shrink-0 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saveStatus.reviews === 'saving' ? 'Saving...' : 'Save Rules'}
            </button>
          </div>
          <SaveFeedback phase={saveStatus.reviews} dirty={hasReviewEditWindowChange} />

          <div className="rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-gray-900 dark:text-white">Edit window</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  Buyers can edit reviews only inside this many hours from original creation. Editing does not reset the
                  timer. Use Save Rules to apply the edit window; switches save individually.
                </div>
              </div>
              <input
                type="number"
                min={1}
                max={168}
                step={1}
                disabled={saveStatus.reviews === 'saving'}
                value={reviewConfigDraft}
                onChange={(e) => setReviewConfigDraft(e.target.value)}
                className="w-24 shrink-0 rounded-lg border border-gray-200/60 bg-white px-2.5 py-1.5 text-right font-mono text-sm outline-none focus:ring-1 focus:ring-focus/50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                aria-label="Review edit window hours"
              />
            </div>
          </div>

          <div className="space-y-2">
            {reviewFlags.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                Review feature flags are not present yet. Run backend bootstrap/migrations before using this control.
              </div>
            ) : (
              reviewFlags.map((flag) => {
                const info = REVIEW_FLAG_LABELS[flag.key] ?? { label: flag.key, hint: flag.description ?? '' };
                const isCollectionOrDesign =
                  flag.key === 'reviews.publicDisplay.collection.enabled' ||
                  flag.key === 'reviews.publicDisplay.design.enabled';
                return (
                  <div
                    key={flag.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-gray-200/60 bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div>
                      <div id={'admin-setting-' + flag.id} className="text-sm font-medium text-gray-900 dark:text-white">{info.label}</div>
                      <div className="text-[11px] text-gray-500 dark:text-gray-400">{info.hint}</div>
                      {isCollectionOrDesign && (
                        <div className="mt-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                          Default OFF for Phase 16B-2.
                        </div>
                      )}
                    </div>
                    <div>
                      <Switch checked={flag.enabled} onChange={(next) => void handleToggleFlag(flag, next)} busy={flagStatus[flag.id] === 'saving'}
                        labelledBy={'admin-setting-' + flag.id} showState />
                      <SaveFeedback phase={flagStatus[flag.id]} />
                    </div>
                 </div>
                );
              })
            )}
          </div>
        </div>
      ) : tab === 'uploads' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Upload Size Limits</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Configure maximum file sizes for each upload type. Use the unit selector (KB / MB / GB) per entry.
                Changes apply across upload screens after you save.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveUploadLimits}
              disabled={!hasUploadChanges || saveStatus.uploads === 'saving'}
              className="shrink-0 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saveStatus.uploads === 'saving' ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
          <SaveFeedback phase={saveStatus.uploads} dirty={hasUploadChanges} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.keys(UPLOAD_KEY_LABELS).map((key) => {
              const info = UPLOAD_KEY_LABELS[key];
              const currentBytes = uploadLimits[key] ?? 0;
              const unit = editedUnits[key] ?? 'MB';
              const editedVal = Number(editedLimits[key] ?? 0);
              const editedBytes = Number.isFinite(editedVal) ? unitToBytes(editedVal, unit) : 0;
              const changed = Number.isFinite(editedVal) && Math.abs(editedBytes - currentBytes) > 1;

              return (
                <div
                  key={key}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    changed
                      ? 'border-transparent bg-calm-tint'
                      : 'border-gray-200/60 bg-white/60 dark:border-white/[0.08] dark:bg-white/[0.02]'
                  }`}
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{info.label}</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">{info.hint}</p>
                    </div>
                    {changed && (
                      <span className="shrink-0 rounded bg-calm-tint px-1.5 py-0.5 text-[10px] font-semibold text-calm-text">
                        Changed
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      aria-label={info.label}
                      min={0.01}
                      step="any"
                      value={editedLimits[key] ?? ''}
                      onChange={(e) => setEditedLimits((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="min-w-0 flex-1 rounded-lg border border-gray-200/60 bg-white px-2.5 py-1.5 text-right font-mono text-sm outline-none transition-shadow focus:ring-1 focus:ring-focus/50 dark:border-white/10 dark:bg-white/5"
                    />
                    <UniversalSelect
                      ariaLabel={`${info.label} unit`}
                      value={unit}
                      onChange={(newUnit) => {
                        const nu = newUnit as SizeUnit;
                        const oldUnit = editedUnits[key] ?? 'MB';
                        const oldVal = Number(editedLimits[key]);
                        if (Number.isFinite(oldVal) && oldVal > 0) {
                          const bytes = unitToBytes(oldVal, oldUnit);
                          const converted = bytesToUnit(bytes, nu);
                          setEditedLimits((prev) => ({ ...prev, [key]: String(parseFloat(converted.toFixed(4))) }));
                        }
                        setEditedUnits((prev) => ({ ...prev, [key]: nu }));
                      }}
                      options={UNIT_OPTIONS}
                      className="w-20 shrink-0 [&_button]:!rounded-lg [&_button]:!px-2 [&_button]:!py-1.5 [&_button]:!text-xs"
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-gray-400 dark:text-gray-500">
                    Current: {formatBytes(currentBytes, bestUnit(currentBytes))}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === 'email-changes' && isSuperAdmin ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Admin Email Change Requests</h2>
            <button
              type="button"
              onClick={() => void fetchEmailChangeRequests()}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-100 dark:border-white/10 dark:text-gray-400 dark:hover:bg-white/5"
            >
              Refresh
            </button>
          </div>

          {emailChangeLoading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : emailChangeRequests.length === 0 ? (
            <div className="rounded-xl border border-gray-200 p-8 text-center dark:border-white/10">
              <p className="text-sm text-gray-500 dark:text-gray-400">No pending email change requests.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {emailChangeRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-gray-950"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">
                          {req.admin?.userProfile?.displayName ?? req.admin?.email ?? 'Unknown admin'}
                        </p>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
                          {req.admin?.role ?? 'Admin'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        From: <strong className="text-gray-700 dark:text-gray-300">{req.admin?.email}</strong>
                      </p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        To: <strong className="text-gray-700 dark:text-gray-300">{req.newEmail}</strong>
                      </p>
                      <p className="text-xs text-gray-400 dark:text-gray-500">
                        Requested {formatDisplayDateTime(req.createdAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleApproveEmailChange(req.id)}
                        disabled={reviewBusyId === req.id}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {reviewBusyId === req.id ? '...' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectDialog({ id: req.id, email: req.newEmail });
                          setRejectReason('');
                        }}
                        disabled={reviewBusyId === req.id}
                        className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900/30 dark:hover:bg-red-900/10"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {rejectDialog ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">Reject Email Change</h3>
                <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
                  Rejecting request to change to <strong>{rejectDialog.email}</strong>.
                  Provide a reason for the rejection (optional).
                </p>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  placeholder="Reason for rejection..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none dark:border-white/10 dark:bg-gray-800"
                />
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectDialog(null);
                      setRejectReason('');
                    }}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium transition hover:bg-gray-100 dark:border-white/10 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRejectEmailChange()}
                    disabled={!!reviewBusyId}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {reviewBusyId ? 'Rejecting...' : 'Confirm Reject'}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default AdminSettingsPage;
