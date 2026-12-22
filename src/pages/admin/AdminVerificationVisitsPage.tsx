import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  physicalVerificationApi,
  getVisitEvidenceProgress,
  type EligibleVisitAgent,
  type PhysicalVerificationDetail,
  type PhysicalVerificationMode,
  type PhysicalVerificationProofKind,
  type PhysicalVerificationStatus,
  type PhysicalVerificationSummary,
} from '@/api/PhysicalVerificationApi';
import useCachedResource from '@/hooks/useCachedResource';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import UniversalSelect from '@/components/forms/UniversalSelect';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import { MediaRenderer } from '@/components/media/MediaRenderer';
import useConfirm from '@/components/ui/useConfirm';
import VisitSlotFields from '@/components/verification/VisitSlotFields';
import {
  initialSlotDrafts,
  localTimeZoneLabel,
  newSlotDraft,
  validateSlotDrafts,
  type VisitSlotDraft,
} from '@/components/verification/visitWindowForm';
import {
  CHIP_BASE,
  FIELD_LABEL,
  formatSlot,
  formatWindow,
  INSET,
  PANEL,
  ROW_DIVIDER,
  VISIT_STATUS_LABEL,
  VISIT_STATUS_TONE,
  visitMethodLabel,
  visitNeedsAgent,
} from '@/components/verification/visitPresentation';

const BTN =
  'inline-flex h-9 min-w-[92px] items-center justify-center rounded-lg px-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';
const BTN_PRIMARY = `${BTN} bg-[color:var(--wiez-action-brand)] text-white hover:bg-[color:var(--wiez-action-brand-hover)]`;
const BTN_QUIET = `${BTN} bg-black/[0.05] text-slate-700 hover:bg-black/[0.08] dark:bg-white/10 dark:text-slate-200`;
const BTN_OK = `${BTN} bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300`;
const BTN_NO = `${BTN} bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300`;

const MIN_OFFERED = 2;
const MAX_OFFERED = 6;
const HTTPS_LINK = /^https:\/\/[^\s/$.?#][^\s]*$/i;
const MEETING_URL_MESSAGE = 'Enter a valid video call link beginning with https://.';

const PROOF_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const PROOF_FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf';
const PROOF_FILE_MAX_BYTES = 10 * 1024 * 1024;

const proofFileProblem = (file: File | null): string | null => {
  if (!file) return null;
  if (!PROOF_FILE_TYPES.includes(file.type)) {
    return 'Choose a JPG, PNG, WebP or PDF file.';
  }
  if (file.size > PROOF_FILE_MAX_BYTES) return 'Choose a file under 10 MB.';
  return null;
};

const PROOF_KIND_OPTIONS: Array<{ value: PhysicalVerificationProofKind; label: string }> = [
  { value: 'WORKSPACE', label: 'Workspace' },
  { value: 'PACKAGING', label: 'Packaging' },
  { value: 'BRANDING', label: 'Branding' },
  { value: 'SIGNAGE', label: 'Signage' },
  { value: 'EQUIPMENT', label: 'Equipment' },
  { value: 'OTHER', label: 'Other' },
];
const PROOF_KIND_LABEL = Object.fromEntries(
  PROOF_KIND_OPTIONS.map((option) => [option.value, option.label]),
) as Record<PhysicalVerificationProofKind, string>;

const OFFERABLE: PhysicalVerificationStatus[] = [
  'ASSIGNED',
  'SCHEDULE_PROPOSED',
  'RESCHEDULE_REQUESTED',
  'ON_HOLD',
  'SCHEDULE_CONFIRMED',
];
const WITHDRAWABLE: PhysicalVerificationStatus[] = [
  'SCHEDULE_PROPOSED',
  'SCHEDULE_CONFIRMED',
  'RESCHEDULE_REQUESTED',
];
const ASSIGNABLE: PhysicalVerificationStatus[] = [
  'PENDING_ASSIGNMENT',
  'ASSIGNED',
  'SCHEDULE_PROPOSED',
  'SCHEDULE_CONFIRMED',
  'RESCHEDULE_REQUESTED',
  'ON_HOLD',
];

const errorMessage = (error: any): string => {
  const message = error?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' && message ? message : 'That did not go through.';
};

const visitLoadError = (error: Error, subject: 'queue' | 'appointment'): string => {
  const status = (error as Error & { response?: { status?: number } }).response?.status;
  if (status === 401 || status === 403) return 'You do not have access to this verification ' + subject + '.';
  if (status === 404 && subject === 'appointment') return 'This verification appointment could not be found.';
  return 'Could not load the verification ' + subject + '. Try again.';
};

const isPast = (iso: string) => new Date(iso).getTime() <= Date.now();

const QueueRow: React.FC<{
  row: PhysicalVerificationSummary;
  active: boolean;
  onSelect: () => void;
}> = ({ row, active, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    aria-current={active ? 'true' : undefined}
    className={`flex w-full items-start gap-2 border-l-2 px-3 py-2.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${
      active
        ? 'border-[color:var(--wiez-action-brand)] bg-black/[0.05] dark:bg-white/[0.08]'
        : 'border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
    }`}
  >
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
        {row.brandName}
      </span>
      <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
        {row.selectedSlotAt
          ? formatWindow(row.selectedSlotAt, row.selectedSlotEndAt)
          : row.assignedAgent
            ? row.assignedAgent.displayName
            : 'Unassigned'}
      </span>
    </span>
    <span className={`${CHIP_BASE} ${VISIT_STATUS_TONE[row.status]}`}>
      {VISIT_STATUS_LABEL[row.status]}
    </span>
  </button>
);

const AssignmentPanel: React.FC<{
  detail: PhysicalVerificationDetail;
  busy: boolean;
  run: (action: () => Promise<unknown>, success: string) => Promise<void>;
  confirm: ReturnType<typeof useConfirm>['confirm'];
}> = ({ detail, busy, run, confirm }) => {
  const { data: agents = [], loading } = useCachedResource<EligibleVisitAgent[]>({
    queryKey: ['verification', 'visit-agents'],
    queryFn: () => physicalVerificationApi.agents(),
  });
  const [choice, setChoice] = useState('');
  useEffect(() => setChoice(''), [detail.id, detail.assignedAgentId]);

  const options = useMemo(
    () =>
      agents.map((agent) => ({
        value: agent.id,
        label: agent.displayName,
        description: `${agent.role === 'SuperAdmin' ? 'Super Admin' : 'Admin'} · ${agent.openVisits} open ${agent.openVisits === 1 ? 'visit' : 'visits'}`,
        disabled: agent.id === detail.assignedAgentId,
      })),
    [agents, detail.assignedAgentId],
  );
  const chosen = agents.find((agent) => agent.id === choice);
  const assigned = Boolean(detail.assignedAgentId);
  const locked = !ASSIGNABLE.includes(detail.status);

  return (
    <section aria-labelledby="visit-assignment" className={`${INSET} mt-5 px-3.5 py-3`}>
      <h3 id="visit-assignment" className={FIELD_LABEL}>
        Assignment
      </h3>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
        {assigned ? (
          <>
            Assigned to{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {detail.assignedAgent?.displayName ?? 'an administrator'}
            </span>
            {detail.assignedAt ? ` since ${formatSlot(detail.assignedAt)}` : ''}
          </>
        ) : (
          'Not assigned. Choose an administrator, or let one claim it.'
        )}
      </p>
      {locked ? (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          This visit is closed, so its assignment can no longer change.
        </p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-start">
          <UniversalSelect
            label={assigned ? 'Reassign to' : 'Assign to'}
            value={choice}
            onChange={setChoice}
            options={options}
            placeholder={loading ? 'Loading administrators…' : 'Choose an administrator'}
            emptyMessage="No active administrator can take visits."
            disabled={busy || loading}
            searchable
            size="sm"
          />
          <button
            type="button"
            className={`${BTN_PRIMARY} sm:mt-6`}
            disabled={busy || !chosen}
            onClick={() =>
              void run(
                () =>
                  physicalVerificationApi.assign(
                    detail.id,
                    choice,
                    detail.assignedAgentId,
                  ),
                assigned
                  ? `Reassigned to ${chosen?.displayName}.`
                  : `Assigned to ${chosen?.displayName}.`,
              )
            }
          >
            {assigned ? 'Reassign' : 'Assign'}
          </button>
          {assigned ? (
            <button
              type="button"
              className={`${BTN_NO} sm:mt-6`}
              disabled={busy}
              onClick={async () => {
                const ok = await confirm({
                  title: 'Unassign this visit?',
                  message: `${detail.assignedAgent?.displayName ?? 'The administrator'} will be told. Any offered or booked time stays as it is until someone takes the visit.`,
                  confirmText: 'Unassign',
                  isDestructive: true,
                });
                if (!ok) return;
                await run(
                  () => physicalVerificationApi.unassign(detail.id, detail.assignedAgentId),
                  'Visit unassigned.',
                );
              }}
            >
              Unassign
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
};

const AdminVerificationVisitsPage: React.FC = () => {
  const { id: routeId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAdminPermissions();
  const canAssign = hasPermission('VERIFICATION_PHYSICAL_ASSIGN');
  const { confirm, ConfirmDialog } = useConfirm();
  const [onlyMine, setOnlyMine] = useState(false);
  const [busy, setBusy] = useState(false);

  const {
    data: queue = [],
    loading: queueLoading,
    error: queueError,
    refetch: refetchQueue,
  } = useCachedResource<PhysicalVerificationSummary[]>({
    queryKey: ['verification', 'visits', onlyMine ? 'mine' : 'all'],
    queryFn: () => physicalVerificationApi.list({ mine: onlyMine || undefined }),
    retainPreviousData: false,
  });

  const selectedId = routeId ?? queue[0]?.id ?? null;

  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useCachedResource<PhysicalVerificationDetail | null>({
    queryKey: ['verification', 'visit', selectedId],
    queryFn: () =>
      selectedId ? physicalVerificationApi.detail(selectedId) : Promise.resolve(null),
    enabled: Boolean(selectedId),
    retainPreviousData: false,
  });

  const ordered = useMemo(
    () =>
      [...queue].sort((a, b) => {
        const aNeeds = visitNeedsAgent(a) ? 0 : 1;
        const bNeeds = visitNeedsAgent(b) ? 0 : 1;
        if (aNeeds !== bNeeds) return aNeeds - bNeeds;
        return a.createdAt < b.createdAt ? -1 : 1;
      }),
    [queue],
  );

  const run = useCallback(
    async (action: () => Promise<unknown>, success: string) => {
      setBusy(true);
      try {
        await action();
        await Promise.all([refetchDetail(), refetchQueue()]);
        toast.success(success);
      } catch (error: any) {
        toast.error(errorMessage(error));
        if (error?.response?.status === 409) {
          await Promise.all([refetchDetail(), refetchQueue()]);
        }
      } finally {
        setBusy(false);
      }
    },
    [refetchDetail, refetchQueue],
  );

  const timeZoneLabel = useMemo(() => localTimeZoneLabel(), []);
  const [slotDrafts, setSlotDrafts] = useState<VisitSlotDraft[]>(() =>
    initialSlotDrafts(MIN_OFFERED),
  );
  const [proposeNote, setProposeNote] = useState('');
  const [offerModeChoice, setOfferModeChoice] =
    useState<PhysicalVerificationMode | null>(null);
  const [meetingUrlDraft, setMeetingUrlDraft] = useState<string | null>(null);
  const [offerAttempted, setOfferAttempted] = useState(false);
  const [withdrawNote, setWithdrawNote] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelBookingOpen, setCancelBookingOpen] = useState(false);

  useEffect(() => {
    setOfferModeChoice(null);
    setMeetingUrlDraft(null);
    setSlotDrafts(initialSlotDrafts(MIN_OFFERED));
    setProposeNote('');
    setOfferAttempted(false);
    setWithdrawNote('');
    setRescheduleOpen(false);
    setCancelBookingOpen(false);
  }, [selectedId]);

  const offerMode: PhysicalVerificationMode = detail?.videoCallAllowed
    ? (offerModeChoice ?? detail.mode ?? 'IN_PERSON')
    : 'IN_PERSON';
  const isVideoOffer = offerMode === 'VIDEO_CALL';
  const meetingUrl = (meetingUrlDraft ?? detail?.meetingUrl ?? '').trim();
  const meetingUrlError = !isVideoOffer
    ? null
    : !meetingUrl
      ? 'Add the video call link the brand will join.'
      : HTTPS_LINK.test(meetingUrl)
        ? null
        : MEETING_URL_MESSAGE;
  const meetingUrlTouched = meetingUrlDraft !== null;

  const slotCheck = useMemo(
    () =>
      validateSlotDrafts(slotDrafts, {
        requireEnd: isVideoOffer,
        min: MIN_OFFERED,
        subject: isVideoOffer ? 'call times' : 'visit times',
      }),
    [slotDrafts, isVideoOffer],
  );
  const slotsStarted = slotDrafts.some((draft) => draft.date || draft.start || draft.end);
  const offerBlockers = [
    ...(meetingUrlError ? [meetingUrlError] : []),
    ...(slotCheck.rows.some((row) => row.date || row.start || row.end)
      ? ['Fix the times marked in red.']
      : []),
    ...(slotCheck.formError ? [slotCheck.formError] : []),
  ];
  const offerReady = offerBlockers.length === 0;

  type ProofSlot = { file: File; kind: PhysicalVerificationProofKind | ''; caption: string; error?: string; uploadedKey?: string; replaces?: string; expectedFileKey?: string };
  const [proofSlots, setProofSlots] = useState<Record<string, ProofSlot>>({});
  const [proofNotice, setProofNotice] = useState('');
  const [evidenceVacancy, setEvidenceVacancy] = useState(false);
  const [deleteProofConfirmation, setDeleteProofConfirmation] = useState<string | null>(null);
  const [proofViewer, setProofViewer] = useState<{ key: string; saved: boolean } | null>(null);
  const proofSequence = useRef(0);
  const proofDialog = useRef<HTMLDialogElement>(null);
  const activeDraft = proofViewer && !proofViewer.saved ? proofSlots[proofViewer.key] : undefined;
  const activeSaved = proofViewer?.saved ? detail?.proofs.find((proof) => proof.id === proofViewer.key) : undefined;
  const [draftPreview, setDraftPreview] = useState('');
  const selectedProofFile = activeDraft?.file;
  const canReplaceSaved = detail?.status === 'VISIT_COMPLETED' && detail.proofEvidence?.supportsReplacement === true;
  const replacementConflict = activeDraft?.replaces && detail?.proofs.find((proof) => proof.id === activeDraft.replaces)?.fileKey !== activeDraft.expectedFileKey;
  const savedProofKey = activeSaved?.fileKey;
  const [savedPreview, setSavedPreview] = useState<{ key: string; url?: string; error?: string }>();
  const [previewRetry, setPreviewRetry] = useState(0);

  useEffect(() => {
    if (!savedProofKey) return;
    let current = true;
    setSavedPreview(undefined);
    void physicalVerificationApi.proofFileUrl(savedProofKey).then((url) => {
      if (current) setSavedPreview({ key: savedProofKey, url });
    }).catch((error) => {
      if (current) setSavedPreview({ key: savedProofKey, error: errorMessage(error) });
    });
    return () => { current = false; };
  }, [previewRetry, savedProofKey]);

  useEffect(() => {
    if (!selectedProofFile || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(selectedProofFile);
    setDraftPreview(url);
    return () => { URL.revokeObjectURL(url); setDraftPreview(''); };
  }, [selectedProofFile]);

  useEffect(() => {
    const dialog = proofDialog.current;
    if (!proofViewer || !dialog || dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }, [proofViewer]);

  const queueProofFiles = (files: File[], target?: string, replacement?: { id: string; fileKey: string }) => {
    if (!files.length || busy) return;
    const valid = files.filter((file) => !proofFileProblem(file));
    const available = target || replacement ? 1 : PROOF_KIND_OPTIONS.length * 3 - Object.keys(proofSlots).length;
    const accepted = valid.slice(0, Math.max(0, available));
    const rejected = files.length - accepted.length;
    setProofNotice(rejected ? `${rejected} ${rejected === 1 ? 'file was' : 'files were'} not added. Use JPG, PNG, WebP or PDF up to 10 MB and check available slots.` : '');
    if (!accepted.length) return;
    if (!target && !replacement) setEvidenceVacancy(false);
    const additions = accepted.map((file) => ({ key: target ?? String(++proofSequence.current), file }));
    setProofSlots((previous) => ({
      ...previous,
      ...Object.fromEntries(additions.map(({ key, file }) => [key, {
        file, kind: previous[key]?.kind ?? '', caption: previous[key]?.caption ?? '', replaces: replacement?.id ?? previous[key]?.replaces, expectedFileKey: replacement?.fileKey ?? previous[key]?.expectedFileKey,
      }])),
    }));
    if (!target) setProofViewer({ key: additions[0].key, saved: false });
  };

  const removeDraftProof = (key: string) => {
    setProofSlots((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setProofViewer(null);
    setProofNotice('');
  };

  const updateProofSlot = (key: string, file: File, patch: Partial<ProofSlot>) => {
    setProofSlots((previous) => previous[key]?.file === file ? { ...previous, [key]: { ...previous[key], ...patch } } : previous);
  };

  const saveProofSlot = async (visitId: string, key: string, slot: ProofSlot) => {
    const kind = slot.kind;
    if (!kind) throw new Error('Choose a category for this file.');
    try {
      const fileKey = slot.uploadedKey ?? (await physicalVerificationApi.uploadProofFile(visitId, slot.file)).s3Key;
      updateProofSlot(key, slot.file, { uploadedKey: fileKey, error: undefined });
      const updated = await physicalVerificationApi.addProof(visitId, { fileKey, kind, caption: slot.caption.trim() || undefined, replaceProofId: slot.replaces, expectedFileKey: slot.expectedFileKey });
      if (slot.replaces && !updated.proofs.some((proof) => proof.id === slot.replaces && proof.fileKey === fileKey)) {
        throw new Error('The saved slot did not confirm the replacement. The original was not deleted.');
      }
      removeDraftProof(key);
    } catch (error) {
      updateProofSlot(key, slot.file, { error: errorMessage(error) });
      throw error;
    }
  };

  const uploadNewProofs = () => {
    if (!detail || busy) return;
    const entries = Object.entries(proofSlots).filter(([, slot]) => !slot.replaces);
    const unclassified = entries.find(([, slot]) => !slot.kind);
    if (unclassified) {
      setProofViewer({ key: unclassified[0], saved: false });
      return;
    }
    if (!entries.length) return;
    void run(async () => {
      let failed = 0;
      for (const [key, slot] of entries) {
        try {
          await saveProofSlot(detail.id, key, slot);
        } catch {
          failed += 1;
        }
      }
      if (failed) {
        await Promise.all([refetchDetail(), refetchQueue()]);
        throw new Error(`${failed} ${failed === 1 ? 'file needs' : 'files need'} attention. Reopen the marked slots to retry.`);
      }
    }, entries.length === 1 ? 'Evidence attached.' : 'Evidence files attached.');
  };

  const [failureReason, setFailureReason] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');

  useEffect(() => {
    setProofSlots({});
    setEvidenceVacancy(false);
    setProofNotice('');
    setProofViewer(null);
    setFailureReason('');
    setDecisionNotes('');
  }, [selectedId]);

  const evidence = detail ? getVisitEvidenceProgress(detail) : null;
  const enoughProof = evidence?.canDecide ?? false;

  const sendOffer = () => {
    if (!detail) return;
    setOfferAttempted(true);
    if (!offerReady) return;
    void run(async () => {
      await physicalVerificationApi.propose(detail.id, {
        windows: slotCheck.windows,
        note: proposeNote.trim() || undefined,
        mode: offerMode,
        meetingUrl: isVideoOffer ? meetingUrl : undefined,
      });
      setSlotDrafts(initialSlotDrafts(MIN_OFFERED));
      setProposeNote('');
      setMeetingUrlDraft(null);
      setOfferAttempted(false);
      setRescheduleOpen(false);
    }, isVideoOffer ? 'Call times and link sent to the brand.' : 'Visit times sent to the brand.');
  };

  return (
    <div className="mx-auto w-full max-w-[1360px] px-3 py-4 sm:px-6 sm:py-6">
      {ConfirmDialog}
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 pb-3 dark:border-white/10">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Verification visits
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Assign a visit, agree a time with the brand, record what you found.
          </p>
        </div>
        <div role="group" aria-label="Filter visit queue" className="inline-flex items-center gap-1 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.06]">
          {[{ label: 'All', mine: false }, { label: 'Mine', mine: true }].map(({ label, mine }) => (
            <button
              key={label}
              type="button"
              onClick={() => setOnlyMine(mine)}
              aria-pressed={onlyMine === mine}
              className={onlyMine === mine ? BTN_PRIMARY : BTN_QUIET}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(200px,23%)_minmax(0,1fr)]">
        <section className={`${PANEL} overflow-hidden`} aria-label="Visit queue">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2.5 dark:border-white/10">
            <h2 className={FIELD_LABEL}>{onlyMine ? 'My visit queue' : 'Visit queue'}</h2>
            {!queueLoading && !queueError ? <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs tabular-nums dark:bg-white/10">{ordered.length}</span> : null}
          </div>
          <div className={`${ROW_DIVIDER} max-h-[45vh] overflow-y-auto lg:max-h-[70vh]`}>
            {queueLoading ? (
              [0, 1, 2, 3].map((key) => (
                <div key={key} className="flex h-[62px] items-center px-4">
                  <div className="h-4 w-40 animate-pulse rounded bg-black/[0.06] dark:bg-white/10" />
                </div>
              ))
            ) : queueError ? (
              <div role="alert" className="px-4 py-7 text-center text-sm text-slate-600 dark:text-slate-300">
                <p>{visitLoadError(queueError, 'queue')}</p>
                <button type="button" className={`${BTN_QUIET} mt-3`} onClick={() => void refetchQueue()}>Retry queue</button>
              </div>
            ) : ordered.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No visits here.
              </p>
            ) : (
              ordered.map((row) => (
                <QueueRow
                  key={row.id}
                  row={row}
                  active={row.id === selectedId}
                  onSelect={() => navigate(`/admin/verification/visits/${row.id}`)}
                />
              ))
            )}
          </div>
        </section>

        <section className={`${PANEL} min-h-[420px] min-w-0 p-3 sm:p-5`} aria-label="Visit workspace">
          {!selectedId ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Select a visit from the queue.</p>
          ) : detailError ? (
            <div role="alert" className="py-8 text-center text-sm text-slate-600 dark:text-slate-300">
              <p>{visitLoadError(detailError, 'appointment')}</p>
              <button type="button" className={`${BTN_QUIET} mt-3`} onClick={() => void refetchDetail()}>Retry appointment</button>
            </div>
          ) : detailLoading ? (
            <div className="animate-pulse" aria-hidden>
              <div className="h-3 w-24 rounded bg-black/[0.06] dark:bg-white/10" />
              <div className="mt-3 h-6 w-56 rounded bg-black/[0.06] dark:bg-white/10" />
              <div className="mt-6 h-20 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]" />
            </div>
          ) : !detail ? (
            <p role="alert" className="py-8 text-center text-sm text-slate-600 dark:text-slate-300">No appointment details were returned.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-white/10">
                <div className="min-w-0 flex-1 basis-48">
                  <p className={FIELD_LABEL}>Brand</p>
                  <h2 className="mt-1 break-words text-lg font-bold text-slate-900 dark:text-white">
                    {detail.brandName}
                  </h2>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={`${CHIP_BASE} ${
                      detail.mode === 'VIDEO_CALL'
                        ? 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300'
                        : 'bg-black/[0.05] text-slate-700 dark:bg-white/10 dark:text-slate-200'
                    }`}
                  >
                    {visitMethodLabel(detail.mode)}
                  </span>
                  <span className={`${CHIP_BASE} ${VISIT_STATUS_TONE[detail.status]}`}>
                    {VISIT_STATUS_LABEL[detail.status]}
                  </span>
                </div>
                {detail.status === 'SCHEDULE_CONFIRMED' && detail.assignedAgentId ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={BTN_QUIET} disabled={busy} aria-expanded={rescheduleOpen} aria-controls="verification-reschedule" onClick={() => setRescheduleOpen((open) => !open)}>
                    {rescheduleOpen ? 'Hide reschedule options' : 'Reschedule'}
                  </button>
                  <button type="button" className={BTN_NO} disabled={busy} aria-expanded={cancelBookingOpen} aria-controls="verification-cancel-booking" onClick={() => setCancelBookingOpen((open) => !open)}>
                    {cancelBookingOpen ? 'Hide cancellation options' : 'Cancel booking'}
                  </button>
                </div>
              ) : null}
              </div>

              {detail.videoCallRequestedAt ? (
                <div className={`${INSET} mt-4 px-3.5 py-3`}>
                  <p className={FIELD_LABEL}>The brand asked for a video call</p>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                    {formatSlot(detail.videoCallRequestedAt)}. Send call times with a
                    link below. Take at least {detail.minProofsForDecision} screenshots
                    on the call as evidence.
                  </p>
                </div>
              ) : null}

              <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Assigned to', detail.assignedAgent?.displayName ?? 'Unassigned'],
                  [
                    'Appointment',
                    detail.selectedSlotAt
                      ? formatWindow(detail.selectedSlotAt, detail.selectedSlotEndAt)
                      : 'Not booked',
                  ],
                  ['Reschedules', `${detail.rescheduleCount} / ${detail.maxReschedules}`],
                  ['Evidence', `${evidence?.count} / ${evidence?.required}`],
                ].map(([label, value]) => (
                  <div key={label} className={`${INSET} px-3 py-2.5`}>
                    <dt className={FIELD_LABEL}>{label}</dt>
                    <dd
                      className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-white"
                      title={value}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>

              {canAssign ? (
                <AssignmentPanel detail={detail} busy={busy} run={run} confirm={confirm} />
              ) : null}

              {!detail.assignedAgentId && ASSIGNABLE.includes(detail.status) ? (
                <div className="mt-5 flex items-center gap-2">
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    disabled={busy}
                    onClick={() =>
                      void run(() => physicalVerificationApi.claim(detail.id), 'Visit claimed.')
                    }
                  >
                    {busy ? 'Working…' : 'Claim'}
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nobody owns this visit yet.
                  </p>
                </div>
              ) : null}

              {detail.status === 'SCHEDULE_PROPOSED' && detail.proposedWindows.length ? (
                <div className={`${INSET} mt-5 px-3.5 py-3`}>
                  <p className={FIELD_LABEL}>Offered to the brand</p>
                  <ul className="mt-1.5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {detail.proposedWindows.map((window) => (
                      <li key={window.startAt}>{formatWindow(window.startAt, window.endAt)}</li>
                    ))}
                  </ul>
                  {detail.meetingUrl && detail.mode === 'VIDEO_CALL' ? (
                    <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      Call link: {detail.meetingUrl}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {detail.status === 'RESCHEDULE_REQUESTED' ? (
                <div className={`${INSET} mt-5 px-3.5 py-3`}>
                  <p className={FIELD_LABEL}>
                    {detail.brandProposedWindows.length
                      ? 'The brand suggested'
                      : 'The brand could not make the offered times'}
                  </p>
                  {detail.brandResponseNote ? (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      “{detail.brandResponseNote}”
                    </p>
                  ) : null}
                  {detail.brandProposedWindows.length ? (
                    <ul className="mt-2 space-y-2">
                      {detail.brandProposedWindows.map((window) => (
                        <li
                          key={window.startAt}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {formatWindow(window.startAt, window.endAt)}
                          </span>
                          <button
                            type="button"
                            className={BTN_OK}
                            disabled={
                              busy ||
                              isPast(window.startAt) ||
                              (detail.mode === 'VIDEO_CALL' && !detail.meetingUrl)
                            }
                            onClick={() =>
                              void run(
                                () =>
                                  physicalVerificationApi.respondToReschedule(detail.id, {
                                    decision: 'ACCEPTED',
                                    selectedSlot: window.startAt,
                                  }),
                                'Time accepted. The brand has been told.',
                              )
                            }
                          >
                            {isPast(window.startAt) ? 'Time passed' : 'Accept this time'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {detail.mode === 'VIDEO_CALL' &&
                  !detail.meetingUrl &&
                  detail.brandProposedWindows.length ? (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                      No call link is on file. Offer the time below with a link instead.
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={BTN_NO}
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            physicalVerificationApi.respondToReschedule(detail.id, {
                              decision: 'DECLINED',
                              note: withdrawNote.trim() || undefined,
                            }),
                          'Postponed. Offer new times when you can.',
                        )
                      }
                    >
                      Postpone
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Or offer different times below.
                    </p>
                  </div>
                </div>
              ) : null}

              {detail.assignedAgentId && OFFERABLE.includes(detail.status) && (detail.status !== 'SCHEDULE_CONFIRMED' || rescheduleOpen) ? (
                <form
                  className="mt-6"
                  noValidate
                  id="verification-reschedule"
                  aria-labelledby="offer-times"
                  onSubmit={(event) => {
                    event.preventDefault();
                    sendOffer();
                  }}
                >
                  <h3 id="offer-times" className={FIELD_LABEL}>
                    {detail.status === 'SCHEDULE_CONFIRMED'
                      ? 'Reschedule: offer new times'
                      : isVideoOffer
                        ? 'Offer call times'
                        : 'Offer visit times'}
                  </h3>
                  {detail.status === 'SCHEDULE_CONFIRMED' ? (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Sending new times replaces the booked appointment. The brand chooses again.
                    </p>
                  ) : null}
                  {detail.videoCallAllowed ? (
                    <div
                      className="mt-2 flex flex-wrap items-center gap-2"
                      role="group"
                      aria-label="Verification method"
                    >
                      {(['IN_PERSON', 'VIDEO_CALL'] as const).map((option) => (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={offerMode === option}
                          disabled={busy}
                          onClick={() => setOfferModeChoice(option)}
                          className={offerMode === option ? BTN_PRIMARY : BTN_QUIET}
                        >
                          {visitMethodLabel(option)}
                        </button>
                      ))}
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Free plan: a live video call can replace the visit.
                      </p>
                    </div>
                  ) : null}

                  {isVideoOffer ? (
                    <Input
                      className="mt-3"
                      type="url"
                      inputMode="url"
                      label="Video call link"
                      required
                      inputSize="sm"
                      autoComplete="off"
                      spellCheck={false}
                      value={meetingUrlDraft ?? detail.meetingUrl ?? ''}
                      disabled={busy}
                      placeholder="https://meet.google.com/abc-defg-hij"
                      aria-label="Video call link"
                      aria-invalid={Boolean((meetingUrlTouched || offerAttempted) && meetingUrlError)}
                      error={
                        (meetingUrlTouched || offerAttempted) && meetingUrlError
                          ? meetingUrlError
                          : undefined
                      }
                      helperText="The full link the brand will open, beginning with https://"
                      onChange={(event) => setMeetingUrlDraft(event.target.value)}
                    />
                  ) : null}

                  <div className="mt-3">
                    <VisitSlotFields
                      drafts={slotDrafts}
                      errors={slotCheck.rows}
                      showErrors={offerAttempted}
                      withEnd={isVideoOffer}
                      minRows={MIN_OFFERED}
                      maxRows={MAX_OFFERED}
                      disabled={busy}
                      optionNoun="Option"
                      timeZoneLabel={timeZoneLabel}
                      onChange={setSlotDrafts}
                      onAdd={() => setSlotDrafts((prev) => [...prev, newSlotDraft()])}
                    />
                  </div>

                  <Textarea
                    className="mt-3"
                    label="Note to the brand"
                    rows={2}
                    maxLength={500}
                    value={proposeNote}
                    disabled={busy}
                    placeholder="Optional. For example, what to have ready."
                    onChange={(event) => setProposeNote(event.target.value)}
                  />

                  {(offerAttempted || slotsStarted) && !offerReady ? (
                    <ul
                      className="mt-2 space-y-0.5 text-xs font-medium text-rose-600 dark:text-rose-300"
                      role="status"
                      aria-live="polite"
                    >
                      {offerBlockers.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="submit" className={BTN_PRIMARY} disabled={busy}>
                      {busy ? 'Sending…' : 'Send to brand'}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      At least {MIN_OFFERED} options, up to {MAX_OFFERED}.
                    </p>
                  </div>
                </form>
              ) : null}

              {detail.assignedAgentId && WITHDRAWABLE.includes(detail.status) && (detail.status !== 'SCHEDULE_CONFIRMED' || cancelBookingOpen) ? (
                <div id="verification-cancel-booking" className="mt-3 flex flex-wrap items-start gap-2">
                  <Input
                    className="min-w-[220px] flex-1"
                    label={detail.status === 'SCHEDULE_CONFIRMED' ? 'Reason for cancellation' : 'Reason for withdrawing'}
                    inputSize="sm"
                    maxLength={500}
                    value={withdrawNote}
                    disabled={busy}
                    placeholder="Optional. The brand sees this."
                    onChange={(event) => setWithdrawNote(event.target.value)}
                  />
                  <button
                    type="button"
                    className={`${BTN_NO} sm:mt-6`}
                    disabled={busy}
                    onClick={async () => {
                      const ok = await confirm({
                        title:
                          detail.status === 'SCHEDULE_CONFIRMED'
                            ? 'Cancel the booked time?'
                            : 'Withdraw these times?',
                        message:
                          'The brand is told and can no longer accept them. The visit waits until you offer new times.',
                        confirmText: detail.status === 'SCHEDULE_CONFIRMED' ? 'Cancel booking' : 'Withdraw',
                        isDestructive: true,
                      });
                      if (!ok) return;
                      await run(
                        () =>
                          physicalVerificationApi.withdraw(
                            detail.id,
                            withdrawNote.trim() || undefined,
                          ),
                        'Withdrawn. The brand has been told.',
                      );
                      setWithdrawNote('');
                    }}
                  >
                    {detail.status === 'SCHEDULE_CONFIRMED' ? 'Review cancellation' : 'Withdraw times'}
                  </button>
                </div>
              ) : null}

              {['SCHEDULE_CONFIRMED', 'VISIT_COMPLETED', 'ASSIGNED'].includes(detail.status) ? (
                <div className={`${INSET} mt-5 min-w-0 p-3 sm:p-4`}>
                  <h3 className={FIELD_LABEL}>
                    {detail.mode === 'VIDEO_CALL'
                      ? `Evidence: screenshots from the call (${evidence?.count} of ${evidence?.required} needed)`
                      : `Evidence (${evidence?.count} of ${evidence?.required} needed)`}
                  </h3>
                  {evidence?.needsReupload ? (
                    <p role="status" className="mt-2 rounded-lg border border-amber-500/30 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                      Earlier evidence needs to be uploaded again. The original records are kept but do not count toward a verdict. Upload replacement evidence below in this visit; you do not need to reschedule.
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-black/[0.035] px-3 py-2 dark:bg-white/[0.06]"
                    onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy'; }}
                    onDrop={(event) => { event.preventDefault(); queueProofFiles(Array.from(event.dataTransfer.files)); }}>
                    <div className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-700 shadow-sm dark:bg-violet-400/15 dark:text-violet-200">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                          <path d="m8 13 5.7-5.7a2 2 0 0 1 2.8 2.8l-7.1 7.1a3.5 3.5 0 0 1-5-5L12 4.6a5 5 0 0 1 7.1 7.1l-7.5 7.5" />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">Drop evidence files here, or browse</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">JPG, PNG, WebP or PDF · Up to 10 MB each</p>
                      </div>
                    </div>
                    {Object.keys(proofSlots).length > 0 ? <button type="button" className={BTN_QUIET} disabled={busy} onClick={() => { setProofSlots({}); setProofNotice(''); }}>Reset drafts</button> : null}
                    <label className={`${BTN_QUIET} relative cursor-pointer focus-within:outline focus-within:outline-2`}>
                      Add files
                      <input className="sr-only" type="file" aria-label="Add evidence files" accept={PROOF_FILE_ACCEPT} multiple disabled={busy || Object.keys(proofSlots).length >= PROOF_KIND_OPTIONS.length * 3}
                        onChange={(event) => { queueProofFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''; }} />
                    </label>
                  </div>
                  <p role="status" className={proofNotice ? 'mt-2 text-xs font-medium text-amber-800 dark:text-amber-200' : 'sr-only'}>{proofNotice}</p>
                  <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Evidence files">
                    {detail.proofs.map((proof, index) => (
                      <li key={proof.id} className="min-w-0">
                        <button type="button" className={`${PANEL} flex w-full min-w-0 items-center gap-2 px-2 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/10`}
                          onClick={() => { setDeleteProofConfirmation(null); setProofViewer({ key: proof.id, saved: true }); }}>
                          <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-violet-500/10 text-[11px] font-semibold text-violet-700 dark:text-violet-200">{index + 1}</span>
                          <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">{proof.fileName || proof.caption || proof.fileKey}</span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{PROOF_KIND_LABEL[proof.kind] ?? proof.kind}{proof.evidenceStatus === 'REUPLOAD_REQUIRED' ? ' · Re-upload required' : ''}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                    {Object.entries(proofSlots).map(([key, slot], index) => (
                      <li key={key} className="min-w-0">
                        <button type="button" className={`${PANEL} w-full min-w-0 px-3 py-2 text-left hover:bg-black/[0.04] dark:hover:bg-white/10`}
                          onClick={() => setProofViewer({ key, saved: false })}>
                          <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-violet-500/10 text-[11px] font-semibold text-violet-700 dark:text-violet-200">{detail.proofs.length + index + 1}</span>
                          <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">{slot.file.name}</span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {slot.kind ? PROOF_KIND_LABEL[slot.kind] : 'Choose category'} · {slot.error ? 'Retry upload' : 'Draft'}
                          </span>
                          </span>
                        </button>
                      </li>
                    ))}
                    {Array.from({ length: Math.max(evidenceVacancy ? 1 : 0, (evidence?.required ?? 3) - detail.proofs.length - Object.keys(proofSlots).length) }, (_, index) => (
                      <li key={index} className="flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-black/[0.035] text-slate-500 dark:bg-white/[0.06] dark:text-slate-300">
                        <label className="relative flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 text-xs focus-within:outline focus-within:outline-2">
                          <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-md bg-violet-500/10 text-[11px] font-semibold text-violet-700 dark:text-violet-200">{detail.proofs.length + Object.keys(proofSlots).length + index + 1}</span> Add file
                          <input type="file" className="sr-only" aria-label={`Add file to evidence slot ${index + 1}`} accept={PROOF_FILE_ACCEPT} disabled={busy}
                            onChange={(event) => { queueProofFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''; }} />
                        </label>
                      </li>
                    ))}
                  </ul>
                  {proofViewer && (activeDraft || activeSaved) ? (
                    <dialog ref={proofDialog} aria-labelledby="visit-proof-title" className="m-auto max-h-[85dvh] w-[min(92vw,440px)] overflow-y-auto rounded-2xl bg-white p-4 text-slate-900 shadow-xl backdrop:bg-black/45 dark:bg-slate-900 dark:text-white"
                      onCancel={(event) => { event.preventDefault(); if (!busy) { setProofViewer(null); setProofNotice(''); } }}>
                      <div className="flex items-start justify-between gap-3">
                        <h4 id="visit-proof-title" className="min-w-0 break-words text-sm font-semibold">{activeDraft?.file.name ?? (activeSaved?.fileName || activeSaved?.caption || 'Saved evidence')}</h4>
                        <button type="button" aria-label="Close evidence viewer" className="min-h-9 min-w-9 rounded-lg text-lg" disabled={busy} onClick={() => { setProofViewer(null); setProofNotice(''); }}>×</button>
                      </div>
                      {activeDraft ? (
                        <div className="mt-2 space-y-3">
                          {draftPreview && activeDraft.file.type.startsWith('image/') ? <MediaRenderer kind="image" src={draftPreview} alt={activeDraft.file.name} maxHeightClassName="max-h-48" className="rounded-xl" />
                            : draftPreview ? <a href={draftPreview} target="_blank" rel="noopener noreferrer" className={BTN_QUIET}>Open file</a> : null}
                          <UniversalSelect label="Evidence category" value={activeDraft.kind} options={[{ value: '', label: 'Choose category' }, ...PROOF_KIND_OPTIONS]} searchable={false} size="sm" disabled={busy}
                            onChange={(value) => {
                              const kind = value as ProofSlot['kind'];
                              const key = proofViewer.key;
                              if (kind && Object.entries(proofSlots).filter(([other, slot]) => other !== key && slot.kind === kind).length >= 3) {
                                setProofNotice('This category already has three drafts. Upload or remove one first.');
                                return;
                              }
                              setProofNotice('');
                              setProofSlots((previous) => previous[key] ? { ...previous, [key]: { ...previous[key], kind } } : previous);
                            }} />
                          <details className="text-xs"><summary>Optional caption</summary>
                            <Input label="Caption" inputSize="sm" value={activeDraft.caption} disabled={busy} onChange={(event) => {
                              const key = proofViewer.key;
                              const caption = event.currentTarget.value;
                              setProofSlots((previous) => previous[key] ? { ...previous, [key]: { ...previous[key], caption } } : previous);
                            }} />
                          </details>
                          {proofNotice || activeDraft.error || replacementConflict ? <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{replacementConflict ? 'The saved file changed. Delete this draft and reopen the saved slot before replacing it.' : proofNotice || activeDraft.error}</p> : null}
                          <div className="flex flex-wrap gap-2">
                            <label className={`${BTN_QUIET} relative cursor-pointer focus-within:outline focus-within:outline-2`}>Replace file
                              <input type="file" aria-label="Replace draft file" className="sr-only" accept={PROOF_FILE_ACCEPT} disabled={busy}
                                onChange={(event) => { queueProofFiles(Array.from(event.currentTarget.files ?? []), proofViewer.key); event.currentTarget.value = ''; }} />
                            </label>
                            <button type="button" className={BTN_NO} disabled={busy} onClick={() => { removeDraftProof(proofViewer.key); setEvidenceVacancy(true); }}>Delete draft</button>
                            <button type="button" className={BTN_PRIMARY} disabled={busy || !activeDraft.kind || Boolean(activeDraft.replaces && !canReplaceSaved) || Boolean(replacementConflict)} onClick={() => {
                              const key = proofViewer.key;
                              const slot = activeDraft;
                              const kind = slot.kind;
                              if (!kind || (slot.replaces && (!canReplaceSaved || replacementConflict))) return;
                              const visitId = detail.id;
                              void run(() => saveProofSlot(visitId, key, slot), slot.replaces ? 'Evidence replaced.' : 'Evidence attached.');
                            }}>{busy ? 'Uploading…' : activeDraft.error ? 'Retry upload' : 'Upload evidence'}</button>
                          </div>
                        </div>
                      ) : activeSaved ? (
                        <div className="mt-2 space-y-3">
                          <p className="text-xs text-slate-500 dark:text-slate-300">{PROOF_KIND_LABEL[activeSaved.kind] ?? activeSaved.kind}</p>
                          {savedPreview?.key === activeSaved.fileKey && savedPreview.url && /\.(jpe?g|png|webp)$/i.test(activeSaved.fileName || activeSaved.fileKey) ? <MediaRenderer kind="image" src={savedPreview.url} alt={activeSaved.fileName || 'Evidence image'} maxHeightClassName="max-h-48" className="rounded-xl" /> : null}
                          {proofNotice || (savedPreview?.key === activeSaved.fileKey && savedPreview.error) ? <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{proofNotice || savedPreview?.error}</p> : null}
                          <div className="flex flex-wrap gap-2">
                            {savedPreview?.key === activeSaved.fileKey && savedPreview.url ? (
                              <a className={BTN_QUIET} href={savedPreview.url} target="_blank" rel="noopener noreferrer">Open original</a>
                            ) : savedPreview?.key === activeSaved.fileKey && savedPreview.error ? (
                              <button type="button" className={BTN_QUIET} onClick={() => setPreviewRetry((version) => version + 1)}>Retry preview</button>
                            ) : <span role="status" className="text-xs">Loading preview…</span>}
                            {canReplaceSaved ? (
                              <label className={`${BTN_QUIET} relative cursor-pointer focus-within:outline focus-within:outline-2`}>Replace file
                                <input type="file" aria-label="Replace saved file" className="sr-only" accept={PROOF_FILE_ACCEPT} disabled={busy}
                                  onChange={(event) => { queueProofFiles(Array.from(event.currentTarget.files ?? []), undefined, activeSaved); event.currentTarget.value = ''; }} />
                              </label>
                            ) : null}
                            {detail.status === 'VISIT_COMPLETED' ? (
                              <button type="button" className={BTN_NO} disabled={busy} onClick={() => {
                                if (deleteProofConfirmation !== activeSaved.id) { setDeleteProofConfirmation(activeSaved.id); return; }
                                void run(async () => {
                                  await physicalVerificationApi.removeProof(detail.id, activeSaved.id);
                                  setEvidenceVacancy(true);
                                  setDeleteProofConfirmation(null);
                                  setProofViewer(null);
                                }, 'Evidence deleted.');
                              }}>{deleteProofConfirmation === activeSaved.id ? 'Confirm deletion' : 'Delete file'}</button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </dialog>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Saved evidence: {evidence?.count} of {evidence?.required}.{!enoughProof ? ' Complete the visit and attach the minimum before a verdict.' : ''}</p>
                    {!proofViewer ? <button type="button" className={BTN_PRIMARY} disabled={busy || !Object.values(proofSlots).some((slot) => !slot.replaces)}
                      onClick={uploadNewProofs}>Upload evidence</button> : null}
                  </div>
                </div>
              ) : null}

              {detail.status === 'VISIT_COMPLETED' && detail.proofCount > 0 ? (
                <div className={`${INSET} mt-5 p-3 sm:p-4`}>
                  <h3 className={FIELD_LABEL}>Verdict</h3>
                  <Textarea
                    className="mt-2"
                    label="Notes"
                    rows={2}
                    value={decisionNotes}
                    disabled={busy}
                    placeholder="Optional"
                    onChange={(event) => setDecisionNotes(event.target.value)}
                  />
                  <Input
                    className="mt-2"
                    label="Reason for failing"
                    inputSize="sm"
                    value={failureReason}
                    disabled={busy}
                    placeholder="Required to fail the visit. The brand reads this."
                    onChange={(event) => setFailureReason(event.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={BTN_OK}
                      disabled={busy || !enoughProof}
                      onClick={() =>
                        void run(
                          () =>
                            physicalVerificationApi.decide(detail.id, {
                              outcome: 'PASSED',
                              notes: decisionNotes.trim() || undefined,
                            }),
                          'Passed. The brand is verified.',
                        )
                      }
                    >
                      Pass
                    </button>
                    <button
                      type="button"
                      className={BTN_NO}
                      disabled={busy || !enoughProof || !failureReason.trim()}
                      onClick={() =>
                        void run(
                          () =>
                            physicalVerificationApi.decide(detail.id, {
                              outcome: 'FAILED',
                              notes: decisionNotes.trim() || undefined,
                              failureReason: failureReason.trim(),
                            }),
                          'Recorded as failed.',
                        )
                      }
                    >
                      Fail
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!enoughProof
                        ? `A verdict needs ${evidence?.required} pieces of evidence.`
                        : !failureReason.trim()
                          ? 'Add a reason to fail the visit.'
                          : ''}
                    </p>
                  </div>
                </div>
              ) : null}

              {['PASSED', 'FAILED', 'DECLINED'].includes(detail.status) ? (
                <div className={`${INSET} mt-6 px-3.5 py-3`}>
                  <p className={FIELD_LABEL}>Closed {formatSlot(detail.decidedAt)}</p>
                  {detail.failureReason || detail.declineReason ? (
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                      {detail.failureReason ?? detail.declineReason}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminVerificationVisitsPage;
