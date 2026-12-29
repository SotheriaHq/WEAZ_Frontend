import { useEffect, useState, type FormEvent } from 'react';
import { useSelector } from 'react-redux';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';
import Button from '@/components/ui/Button';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { sponsorshipAdminApi, sponsorshipUuid, type SponsorshipDraft, type SponsorshipRecord, type SponsorshipReport } from '@/api/SponsoredPlacementApi';
import type { RootState } from '@/store';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const emptyDraft: SponsorshipDraft = { productId: '', categoryId: '', mediaId: '', headline: '', startsAt: '', endsAt: '' };
const fieldClass = 'w-full rounded-xl border border-black/15 bg-transparent px-3 py-2 text-sm dark:border-white/20';
const panelClass = 'min-w-0 space-y-3 rounded-2xl border border-black/10 p-4 dark:border-white/15';

const displayDate = (value: string) => {
  const timestamp = new Date(value);
  return Number.isFinite(timestamp.getTime()) ? formatDisplayDateTime(timestamp) : 'Unavailable';
};

function Field({ label, value, onChange, type = 'text', maxLength }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'datetime-local';
  maxLength?: number;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-sm font-semibold">
      <span>{label}</span>
      <input className={fieldClass} required type={type} value={value} maxLength={maxLength}
        autoComplete="off" onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function CampaignRow({ item, canManage, canApprove, refresh }: {
  item: SponsorshipRecord;
  canManage: boolean;
  canApprove: boolean;
  refresh: () => void;
}) {
  const [reference, setReference] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SponsorshipReport | null>(null);

  const act = async (perform: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await perform();
    } catch {
      setNotice('The request could not be completed. Check your approval, access, and campaign details, then try again.');
    } finally {
      setBusy(false);
    }
  };

  const approve = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const expiration = Date.parse(expiresAt);
    if (!reference.trim() || !Number.isFinite(expiration) || expiration < Date.parse(item.endsAt)) {
      setNotice('Supply a valid approval reference and an expiry that covers the campaign.');
      return;
    }
    void act(async () => {
      await sponsorshipAdminApi.approve(item.id, reference.trim(), new Date(expiration).toISOString());
      setReference('');
      setExpiresAt('');
      refresh();
    });
  };

  const revoke = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason.trim()) {
      setNotice('Enter a reason for revoking this campaign.');
      return;
    }
    void act(async () => {
      await sponsorshipAdminApi.revoke(item.id, reason.trim());
      setReason('');
      setReport(null);
      refresh();
    });
  };

  const showReport = () => void act(async () => {
    setReport(null);
    setReport(await sponsorshipAdminApi.report(item.id));
  });

  return (
    <li className={panelClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 break-words text-lg font-extrabold">{item.headline}</h2>
        <span className="rounded-full bg-black/5 px-2.5 py-1 text-xs font-bold dark:bg-white/10">{item.status}</span>
      </div>
      <dl className="grid gap-2 break-all text-xs sm:grid-cols-2">
        <div><dt className="font-bold">Product</dt><dd>{item.productId}</dd></div>
        <div><dt className="font-bold">Category</dt><dd>{item.categoryId}</dd></div>
        <div><dt className="font-bold">Approved product media ID</dt><dd>{item.mediaId}</dd></div>
        <div><dt className="font-bold">Campaign dates</dt><dd>{displayDate(item.startsAt)} to {displayDate(item.endsAt)}</dd></div>
        {item.approvalReference ? <div><dt className="font-bold">Approval reference</dt><dd>{item.approvalReference}</dd></div> : null}
        {item.approvalExpiresAt ? <div><dt className="font-bold">Approval expires</dt><dd>{displayDate(item.approvalExpiresAt)}</dd></div> : null}
      </dl>
      {canApprove && item.status === 'DRAFT' ? (
        <form className="grid items-end gap-3 sm:grid-cols-3" onSubmit={approve}>
          <Field label="Advertising approval reference" value={reference} onChange={setReference} maxLength={120} />
          <Field label="Approval expires (local time)" value={expiresAt} onChange={setExpiresAt} type="datetime-local" />
          <Button type="submit" size="sm" variant="brand" disabled={busy}>Approve campaign</Button>
        </form>
      ) : null}
      {canManage && item.status !== 'REVOKED' ? (
        <form className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end" onSubmit={revoke}>
          <div className="min-w-0 flex-1"><Field label="Reason for revocation" value={reason} onChange={setReason} maxLength={240} /></div>
          <Button type="submit" size="sm" variant="danger" disabled={busy}>Revoke campaign</Button>
        </form>
      ) : null}
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={showReport}>View campaign totals</Button>
      {report ? (
        <div role="status" className="space-y-1 text-sm">
          <p>Recorded impressions: {Number.isSafeInteger(report.impressions) ? report.impressions : 'Withheld'}</p>
          <p>Recorded clicks: {Number.isSafeInteger(report.clicks) ? report.clicks : 'Withheld'}</p>
          {report.suppressed ? <p>Totals are withheld before a campaign closes or when below the reporting threshold.</p> : null}
        </div>
      ) : null}
      {notice ? <p role="alert" className="text-sm font-semibold">{notice}</p> : null}
    </li>
  );
}

function SponsorshipWorkspace({ canManage, canApprove }: { canManage: boolean; canApprove: boolean }) {
  const [campaigns, setCampaigns] = useState<SponsorshipRecord[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState(emptyDraft);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const refresh = () => {
    setCursor(undefined);
    setRevision((number) => number + 1);
  };

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setLoadError(false);
    void sponsorshipAdminApi.list(request.signal, cursor).then((result) => {
      if (request.signal.aborted) return;
      setCampaigns(Array.isArray(result?.items) ? result.items : []);
      setNextCursor(result?.nextCursor ?? null);
    }).catch(() => {
      if (!request.signal.aborted) {
        setCampaigns([]);
        setLoadError(true);
      }
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [cursor, revision]);

  const update = (key: keyof SponsorshipDraft, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || saving) return;
    const productId = draft.productId.trim();
    const categoryId = draft.categoryId.trim();
    const mediaId = draft.mediaId.trim();
    const headline = draft.headline.trim();
    const start = Date.parse(draft.startsAt);
    const end = Date.parse(draft.endsAt);
    if (![productId, categoryId, mediaId].every((id) => sponsorshipUuid.test(id)) || !headline ||
        !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 30 * 86_400_000) {
      setMessage('Check the three IDs, enter a headline, and choose a campaign window of up to 30 days.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await sponsorshipAdminApi.create({
        productId, categoryId, mediaId, headline,
        startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(),
      });
      setDraft(emptyDraft);
      setMessage('Campaign draft saved. It cannot be shown until independently approved and the pilot is enabled.');
      refresh();
    } catch {
      setMessage('The draft was not confirmed. Refresh the list before retrying.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {canManage ? (
        <form className={panelClass} onSubmit={(event) => void create(event)}>
          <h2 className="text-lg font-extrabold">Create a campaign draft</h2>
          <p className="text-sm">Use a public Market product, its category and a product media ID. Do not enter personal data.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Product ID" value={draft.productId} onChange={(value) => update('productId', value)} maxLength={36} />
            <Field label="Market category ID" value={draft.categoryId} onChange={(value) => update('categoryId', value)} maxLength={36} />
            <Field label="Product media ID" value={draft.mediaId} onChange={(value) => update('mediaId', value)} maxLength={36} />
            <Field label="Campaign headline" value={draft.headline} onChange={(value) => update('headline', value)} maxLength={180} />
            <Field label="Starts (local time)" value={draft.startsAt} onChange={(value) => update('startsAt', value)} type="datetime-local" />
            <Field label="Ends (local time)" value={draft.endsAt} onChange={(value) => update('endsAt', value)} type="datetime-local" />
          </div>
          <Button type="submit" size="sm" variant="brand" loading={saving}>Create draft</Button>
          {message ? <p role="status" className="text-sm">{message}</p> : null}
        </form>
      ) : null}
      {loading ? <p role="status">Loading campaigns…</p> : null}
      {loadError ? <p role="alert">Campaigns could not load. The pilot API may not be available yet.</p> : null}
      {!loading && !loadError && !campaigns.length ? <p>No campaigns on this page.</p> : null}
      <ul className="space-y-4">
        {campaigns.map((item) =>
          <CampaignRow key={item.id} item={item} canManage={canManage} canApprove={canApprove} refresh={refresh} />
        )}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={loading} onClick={refresh}>
          {cursor ? 'Return to latest campaigns' : 'Refresh campaigns'}
        </Button>
        {nextCursor && !loadError ? (
          <Button type="button" variant="secondary" size="sm" disabled={loading} onClick={() => setCursor(nextCursor)}>
            Older campaigns
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminSponsoredPlacementsPage() {
  const profileId = useSelector((state: RootState) => state.user.profile?.id);
  const { hasPermission, isSuperAdmin } = useAdminPermissions();
  if (!profileId || !hasPermission('sponsorship.read')) return null;
  return (
    <main className="space-y-5">
      <AdminBreadcrumb segments={[{ label: 'Sponsored placements' }]} />
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold">Sponsored placements</h1>
        <p className="text-sm">Nigeria contextual pilot. Staff approval does not enable placements. Public delivery has a separate release gate.</p>
      </div>
      <SponsorshipWorkspace key={profileId} canManage={hasPermission('sponsorship.manage')}
        canApprove={isSuperAdmin && hasPermission('sponsorship.approve')} />
    </main>
  );
}
