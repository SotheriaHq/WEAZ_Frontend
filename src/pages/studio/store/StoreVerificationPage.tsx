import PersonalIdentityCheck from '@/components/studio/verification/PersonalIdentityCheck';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSmartBack } from '@/hooks/useSmartBack';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCachedResource } from '@/hooks/useCachedResource';
import Button from '@/components/ui/Button';
import type { RootState } from '@/store';
import { patchUser } from '@/features/userSlice';
import { brandApi } from '@/api/BrandApi';
import VerificationHistoryPanel from '@/components/studio/verification/VerificationHistoryPanel';
import { getVerificationCallToAction, verificationStatusLabel } from '@/components/studio/verification/verificationShared';
import { AruIcon } from '@/components/icons/AruIcon';
import type { VerificationInfoItem, VerificationStatusResponse } from '@/types/verification';
import StudioPageSkeleton from '@/components/studio/StudioPageSkeleton';
import VisitScheduleModal, {
  BRAND_VISIT_QUERY_KEY,
  VisitStepTrigger,
} from '@/components/studio/verification/VisitScheduleModal';
import { physicalVerificationApi, type BrandVisitView } from '@/api/PhysicalVerificationApi';
import { formatWindow } from '@/components/verification/visitPresentation';
import { getActiveBrandId } from '@/lib/brandAccess';
import { useRealtime } from '@/realtime';
import { getVisitAppointmentState, getBrandBadgeDisplay } from './verificationWorkspacePresentation';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';
import { showNotice } from '@/components/ui/NoticeModal';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const EVIDENCE_LABELS: Record<string, string> = {
  OWNER_PHOTO: 'Owner photo', ID_FRONT: 'Government ID (front)', ID_BACK: 'Government ID (back)',
  CAC_CERTIFICATE: 'Business registration', AUTHORITY_PROOF: 'Authority proof', SIGNED_LETTER: 'Signed declaration',
};
const VERIFICATION_JOURNEY = [
  { step: 1, label: 'Profile', heading: 'Store profile' },
  { step: 2, label: 'Apply', heading: 'Identity & evidence submission' },
  { step: 3, label: 'Review', heading: 'Under ARU review' },
  { step: 4, label: 'Visit', heading: 'Verification visit or video call' },
  { step: 5, label: 'Approved', heading: 'Verification approved' },
] as const;
const TOTAL_VERIFICATION_STEPS = VERIFICATION_JOURNEY.length;

const VERIFICATION_CHECKLIST = [
  {
    step: 1,
    doneFrom: 2,
    activeAt: 1,
    title: 'Set up store profile',
    body: 'Storefront name, brand username and logo configured.',
  },
  {
    step: 2,
    doneFrom: 3,
    activeAt: 2,
    title: 'Provide legal & evidence details',
    body: 'Legal identity, CAC number, business address and ID uploads.',
  },
  {
    step: 3,
    doneFrom: 3,
    activeAt: 0,
    title: 'Sign & submit for review',
    body: 'Sign the legal letter to enter the compliance review queue.',
  },
  {
    step: 4,
    doneFrom: 5,
    activeAt: 4,
    title: 'Verification visit or video call',
    body: 'After your documents pass, a short visit or video call confirms your workspace.',
  },
] as const;

function draftHasValues(
  draft: { lastSavedAt?: string | null; draftData?: object | null } | null | undefined,
): boolean {
  if (draft?.lastSavedAt) return true;
  return Object.values(draft?.draftData ?? {}).some((value: unknown) => {
    if (typeof value === 'string') return value.trim().length > 0;
    if (typeof value === 'number') return Number.isFinite(value);
    if (!value || typeof value !== 'object') return false;
    return Object.values(value as Record<string, unknown>).some((nested) =>
      typeof nested === 'string' ? nested.trim().length > 0 : nested != null,
    );
  });
}

export default function StoreVerificationPage() {
  const navigate = useNavigate();
  const smartBack = useSmartBack('/studio/store');
  const location = useLocation();
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.user.profile);
  const brandId = user?.id;
  const workspaceId = getActiveBrandId(user);
  const activeBrandId = workspaceId ?? brandId;
  const { onNotification } = useRealtime();

  const queryClient = useQueryClient();
  const verificationKey = useMemo(
    () => ['store', 'management', 'verification', brandId ?? 'anon', activeBrandId ?? 'none'] as const,
    [brandId, activeBrandId],
  );
  const statusQuery = useQuery<VerificationStatusResponse | null>({
    queryKey: verificationKey,
    enabled: Boolean(brandId),
    queryFn: async ({ signal }) => {
      const result = await brandApi.getVerificationStatus(brandId!, { force: true, signal });
      if (workspaceId && result.brandId !== workspaceId) throw new Error('Verification status belongs to a different workspace.');
      return result;
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
  const statusResource = { ...statusQuery, loading: statusQuery.isLoading };
  useEffect(() => {
    if (brandId) void statusQuery.refetch();
  }, [brandId, location.key, statusQuery.refetch]);
  const status = statusResource.data ?? null;
  const draftResource = useCachedResource<boolean>({
    queryKey: ['store', 'verification', 'hasDraft', brandId ?? 'anon', activeBrandId ?? 'none'],
    retainPreviousData: false,
    enabled: Boolean(brandId) && status?.verificationStatus === 'NOT_SUBMITTED',
    queryFn: async ({ signal }) => draftHasValues(await brandApi.getVerificationDraft(brandId!, { signal })),
  });
  useEffect(() => {
    if (status && (!workspaceId || status.brandId === workspaceId)) postStudioNativeEvent({ type: 'STORE_VERIFICATION_STATUS', status: status.verificationStatus });
  }, [status, workspaceId]);
  const hasDraft = draftResource.data ?? false;
  const loading = statusResource.loading || draftResource.loading;
  const setStatus = useCallback(
    (
      next:
        | VerificationStatusResponse
        | null
        | ((current: VerificationStatusResponse | null) => VerificationStatusResponse | null),
    ) => {
      queryClient.setQueryData<VerificationStatusResponse | null>(verificationKey, (current) =>
        typeof next === 'function' ? next(current ?? null) : next,
      );
    },
    [queryClient, verificationKey],
  );
  const [saving, setSaving] = useState(false);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdownNow(Date.now());
    }, 60_000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!user || !status) return;
    if (
      user.verificationStatus !== status.verificationStatus ||
      user.isVerifiedBrand !== status.badgeState.isVerifiedBrand ||
      user.verificationBadgeVisible !== status.badgeState.verificationBadgeVisible ||
      user.verifiedExplanationUrl !== status.badgeState.verifiedExplanationUrl
    ) {
      dispatch(
        patchUser({
          id: user.id,
          verificationStatus: status.verificationStatus,
          isVerifiedBrand: status.badgeState.isVerifiedBrand,
          verificationBadgeVisible: status.badgeState.verificationBadgeVisible,
          verifiedExplanationUrl: status.badgeState.verifiedExplanationUrl,
        }),
      );
    }
  }, [dispatch, status, user]);

  const loadError = statusResource.error ?? draftResource.error;
  useEffect(() => {
    if (!loadError) return;
    toast.error(
      (loadError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Unable to load verification status',
    );
  }, [loadError]);

  const physicalPending = status?.verificationStatus === 'PHYSICAL_PENDING';
  const visitKey = useMemo(
    () => [...BRAND_VISIT_QUERY_KEY, brandId ?? 'anon', activeBrandId ?? 'none'] as const,
    [brandId, activeBrandId],
  );
  const visitResource = useQuery<BrandVisitView | null>({
    queryKey: visitKey,
    queryFn: () => physicalVerificationApi.mine(),
    enabled: Boolean(brandId) && physicalPending,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: physicalPending ? 30_000 : false,
  });
  useEffect(() => {
    if (!brandId) return;
    return onNotification((notification: { type?: string; payload?: { brandId?: string } }) => {
      if (!notification.type?.startsWith('VERIFICATION_')) return;
      if (notification.payload?.brandId && notification.payload.brandId !== activeBrandId &&
          notification.payload.brandId !== brandId) return;
      void queryClient.invalidateQueries({ queryKey: verificationKey });
      void queryClient.invalidateQueries({ queryKey: visitKey });
    });
  }, [activeBrandId, brandId, onNotification, queryClient, verificationKey, visitKey]);
  const visit = physicalPending ? (visitResource.data ?? null) : null;
  const appointment = getVisitAppointmentState(visit, visitResource.isPending, visitResource.isError);
  const badge = getBrandBadgeDisplay(status?.verificationStatus, status?.badgeState.verificationBadgeVisible);
  const [visitOpen, setVisitOpen] = useState(false);
  const refetchVisit = visitResource.refetch;
  const refetchStatus = statusQuery.refetch;
  const refreshVisit = useCallback(async () => {
    await Promise.all([refetchVisit(), refetchStatus()]);
  }, [refetchStatus, refetchVisit]);
  const closeVisit = useCallback(() => setVisitOpen(false), []);

  const visitMethod = visit?.mode === 'VIDEO_CALL' ? 'video call' : 'verification visit';
  const visitAction = useMemo(() => {
    if (!visit) return null;
    if (visit.canRespond) {
      return {
        label: 'Choose a time',
        body: `Times for your ${visitMethod} are ready. Accept one, suggest another time, or decline.`,
      };
    }
    if (visit.status === 'SCHEDULE_CONFIRMED' && visit.selectedSlotAt) {
      return {
        label: 'View appointment',
        body: `Your ${visitMethod} is booked for ${formatWindow(visit.selectedSlotAt, visit.selectedSlotEndAt)}.`,
      };
    }
    if (visit.status === 'RESCHEDULE_REQUESTED') {
      return {
        label: 'View visit status',
        body: `Your request for a different time was sent. You will be notified when a new ${visitMethod} time is agreed.`,
      };
    }
    if (visit.status === 'DECLINED') {
      return {
        label: 'View visit status',
        body: 'You declined verification, so this attempt has ended.',
      };
    }
    return {
      label: 'View visit status',
      body: `Your documents passed. Times for your ${visitMethod} will appear below when they are offered.`,
    };
  }, [visit, visitMethod]);

  const callToAction = useMemo(
    () =>
      status?.verificationStatus === 'NOT_SUBMITTED' && hasDraft
        ? {
            primaryLabel: 'Continue draft process',
            primaryTo: '/studio/verification/apply',
          }
        : getVerificationCallToAction(status),
    [hasDraft, status],
  );

  const statusDisplayLabel = verificationStatusLabel(
    status?.verificationStatus,
  );

  const handleCancel = async () => {
    if (!brandId || !status) return;
    try {
      setSaving(true);
      await brandApi.cancelVerification(brandId, status.updatedAt);
      const refreshed = await brandApi.getVerificationStatus(brandId, {
        force: true,
      });
      setStatus(refreshed);
      toast.success('Verification request cancelled');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Unable to cancel the verification request',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNudgePreference = async (nudgeOptOut: boolean) => {
    if (!brandId) return;
    try {
      setSaving(true);
      const response = await brandApi.setVerificationNudgeOptOut(
        brandId,
        nudgeOptOut,
      );
      setStatus((current) =>
        current
          ? {
              ...current,
              nudgeOptOut: response.nudgeOptOut,
              updatedAt: response.updatedAt,
            }
          : current,
      );
      toast.success(
        nudgeOptOut
          ? 'Verification reminders turned off'
          : 'Verification reminders turned back on',
      );
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Unable to update reminder preference',
      );
    } finally {
      setSaving(false);
    }
  };

  const infoItems = status?.infoRequestedItems ?? [];
  const storePending = status?.storeReadiness?.pending ?? [];
  const cooldownTarget = useMemo(() => {
    if (!status) return null;

    if (status.cooldownExpiresAt) {
      const parsed = new Date(status.cooldownExpiresAt);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    if (status.cooldownRemainingDays > 0) {
      return new Date(countdownNow + status.cooldownRemainingDays * 24 * 60 * 60 * 1000);
    }

    return null;
  }, [countdownNow, status]);
  const cooldownRemainingText = useMemo(() => {
    if (!cooldownTarget) return null;

    const diffMs = cooldownTarget.getTime() - countdownNow;
    if (diffMs <= 0) return 'You can reapply now';

    const totalMinutes = Math.floor(diffMs / (60 * 1000));
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;

    if (days > 0) {
      return `${days} day${days === 1 ? '' : 's'}, ${hours} hour${hours === 1 ? '' : 's'} remaining`;
    }
    if (hours > 0) {
      return `${hours} hour${hours === 1 ? '' : 's'}, ${minutes} min remaining`;
    }
    return `${Math.max(1, minutes)} min remaining`;
  }, [cooldownTarget, countdownNow]);

  const handlePrimaryAction = () => {
    if (physicalPending) {
      if (visit) setVisitOpen(true);
      else if (appointment === 'error') void refetchVisit();
      return;
    }

    if (badge.approved) {
      navigate('/studio/store');
      return;
    }

    if (
      storePending.length > 0 &&
      callToAction.primaryTo === '/studio/verification/apply'
    ) {
      const first = storePending[0];
      showNotice({
        title: 'Finish your store first',
        message: `Verification opens once your store is complete and published. Still to do: ${storePending
          .map((step) => step.label)
          .join(', ')}.`,
        action: {
          label: `Go to: ${first.label}`,
          onSelect: () =>
            navigate(first.href, {
              state: {
                from: `${location.pathname}${location.search}${location.hash}`,
              },
            }),
        },
      });
      return;
    }

    if (
      callToAction.primaryTo === '/studio/verification'
    ) {
      const target = document.getElementById('verification-current-state');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    navigate(callToAction.primaryTo, {
      state: {
        from: `${location.pathname}${location.search}${location.hash}`,
      },
    });
  };

  const appointmentLabel = appointment === 'error' ? 'Retry appointment check' :
    appointment === 'loading' ? 'Checking appointment…' : 'Waiting for appointment';
  const heroPrimaryLabel = physicalPending
    ? (visitAction?.label ?? appointmentLabel)
    : badge.approved ? 'View store'
    : visitAction
    ? visitAction.label
    : callToAction.primaryTo === '/studio/verification' &&
    (status?.verificationStatus === 'PENDING' ||
      status?.verificationStatus === 'IN_REVIEW')
      ? 'View status'
      : callToAction.primaryLabel;

  const currentStep = useMemo(() => {
    if (badge.approved) return 5;
    if (status?.verificationStatus === 'PHYSICAL_PENDING') return 4;
    if (
      status?.verificationStatus === 'PENDING' ||
      status?.verificationStatus === 'IN_REVIEW'
    )
      return 3;
    return storePending.length ? 1 : 2;
  }, [badge.approved, status, storePending.length]);
  const currentJourney =
    VERIFICATION_JOURNEY.find((entry) => entry.step === currentStep) ?? VERIFICATION_JOURNEY[1];
  const nextActionBody =
    currentStep === 5
      ? badge.body
      : currentStep === 4
        ? (visitAction?.body ?? (appointment === 'error'
          ? 'We could not check your appointment. Retry to load the current status.'
          : appointment === 'loading' ? 'Checking for your visit or video call…'
          : 'Your documents passed. No appointment times have been offered yet.'))
        : currentStep === 3
          ? 'ARU is reviewing your documents. You will be notified when anything changes.'
          : 'Complete your verification sequence to earn verified brand status. Draft state saves automatically.';

  if (loading) {
    return <StudioPageSkeleton variant="detail" />;
  }

  if (!status) return <section role="alert" className="p-5 space-y-3"><p>Verification status could not be loaded. Your submission and evidence remain saved.</p><Button onClick={() => void statusQuery.refetch()}>Retry status</Button></section>;

  return (
    <div className="space-y-4 bg-surface min-h-screen">
      <PersonalIdentityCheck key={status?.brandId} brandId={status?.brandId}/>
      {/* Navigation Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={smartBack}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface-variant shadow-sm transition hover:bg-surface-container-low hover:text-on-surface"
          aria-label="Go back"
        >
          ←
        </button>
        <nav className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-on-surface-variant">
          <Link to="/studio/store" className="transition hover:text-primary">
            Store
          </Link>
          <span className="text-outline-variant">/</span>
          <span className="text-primary font-bold">Verification</span>
        </nav>
      </div>

      {/* Progress Stepper Banner */}
      <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest px-5 py-4 shadow-[0_8px_32px_rgba(109,35,249,0.04)] relative overflow-hidden">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-on-surface-variant mb-1">
              Verification Workspace
            </p>
            <h2 className="text-base font-bold text-on-surface">
              Step {currentStep} of {TOTAL_VERIFICATION_STEPS} —{' '}
              {currentStep === 4 && visit
                ? visit.mode === 'VIDEO_CALL'
                  ? 'Video call verification'
                  : 'Verification visit'
                : currentJourney.heading}
            </h2>
          </div>
          <div className="flex flex-1 max-w-md items-center gap-3">
            {VERIFICATION_JOURNEY.map(({ step, label }) => {
              const isFlowComplete = currentStep === TOTAL_VERIFICATION_STEPS;
              const isDone =
                step < currentStep || (isFlowComplete && step === currentStep);
              const isCurrent = step === currentStep && !isDone;
              return (
                <div key={step} className="flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className={`h-1.5 w-full rounded-full transition-all duration-500 ${
                      isDone
                        ? 'bg-primary'
                        : isCurrent
                          ? 'bg-tertiary animate-pulse'
                          : 'bg-surface-container-highest'
                    }`}
                  />
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isDone || isCurrent
                        ? 'text-primary'
                        : 'text-on-surface-variant/60'
                    }`}
                  >
                    {label}
                  </span>
                  {step === 4 && physicalPending && visit ? (
                    <VisitStepTrigger visit={visit} onOpen={() => setVisitOpen(true)} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>


      {/* Store-readiness gate.
          A verified badge needs an APPROVED verification AND an open store, so
          verifying before the store is finished produces an approval that
          changes nothing visible — the brand assumes it failed. Block entry here
          and link to the exact step that is outstanding. */}
      {storePending.length > 0 &&
      status?.verificationStatus !== 'APPROVED' &&
      status?.verificationStatus !== 'PENDING' &&
      status?.verificationStatus !== 'IN_REVIEW' &&
      status?.verificationStatus !== 'PHYSICAL_PENDING' ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300">
            ⚠️ Finish your store first
          </p>
          <p className="mt-2 text-sm leading-relaxed text-amber-900 dark:text-amber-300">
            You can apply for verification once your store is complete and published.
            Being verified only shows a badge on an open store, so we hold the
            application until these are done:
          </p>
          <ul className="mt-4 space-y-2">
            {storePending.map((step) => (
              <li key={step.code}>
                <Link
                  to={step.href}
                  state={{
                    from: `${location.pathname}${location.search}${location.hash}`,
                  }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white/80 p-3 text-sm text-amber-900 transition hover:bg-theme dark:border-amber-500/30 dark:text-amber-300"
                >
                  <span className="font-semibold">{step.label}</span>
                  <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Fix →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {status?.verificationStatus === 'REJECTED' &&
      status.rejectionReasons.length > 0 ? (
        <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10">
          <p className="text-xs font-bold uppercase tracking-widest text-rose-700 dark:text-rose-300">
            Review Outcome Feedback
          </p>
          <ul className="mt-3 space-y-2 text-xs text-rose-900 dark:text-rose-300">
            {status.rejectionReasons.map((reason) => (
              <li key={`${reason.code}-${reason.label}`}>• {reason.label}</li>
            ))}
          </ul>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-rose-200/80 bg-white/80 p-4 dark:border-rose-500/30">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Applied on
              </p>
              <p className="mt-1 text-xs font-semibold text-rose-950">
                {status.verificationSubmittedAt
                  ? formatDisplayDateTime(status.verificationSubmittedAt)
                  : 'Not recorded'}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200/80 bg-white/80 p-4 dark:border-rose-500/30">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Reapply Window
              </p>
              {status.cooldownRemainingDays > 0 && cooldownTarget ? (
                <>
                  <p className="mt-1 text-xs font-semibold text-rose-950">
                    {cooldownTarget.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                    {cooldownRemainingText}
                  </p>
                </>
              ) : (
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Eligible to reapply now
                  </p>
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate('/studio/verification/apply', {
                        state: {
                          from: `${location.pathname}${location.search}${location.hash}`,
                        },
                      })
                    }
                  >
                    Start new attempt
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {status?.verificationStatus === 'ADDITIONAL_INFO_REQUESTED' ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300">
            More Information Requested
          </p>
          {status.infoRequestedAt ? (
            <p className="mt-2 text-xs text-amber-900 dark:text-amber-300">
              Requested {formatDisplayDateTime(status.infoRequestedAt)}
            </p>
          ) : null}
          {status.infoRequestMessage ? (
            <p className="mt-2 text-xs leading-relaxed text-amber-900 dark:text-amber-300">
              {status.infoRequestMessage}
            </p>
          ) : null}
          {infoItems.length > 0 ? (
            <ul className="mt-4 space-y-2 text-xs text-amber-900 dark:text-amber-300">
              {infoItems.map((item: VerificationInfoItem) => (
                <li
                  key={`${item.field}-${item.label}`}
                  className="rounded-xl border border-amber-200 bg-white/80 p-3 dark:border-amber-500/30"
                >
                  <span className="font-semibold">{item.label}</span>
                  {item.message ? `: ${item.message}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-5">
            <Button
              size="sm"
              onClick={() =>
                navigate('/studio/verification/apply', {
                  state: {
                    from: `${location.pathname}${location.search}${location.hash}`,
                  },
                })
              }
            >
              Make requested changes
            </Button>
          </div>
        </section>
      ) : null}

      {/* Main Content Bento Grid */}
      <section className="grid gap-4 lg:grid-cols-10">
        {/* Left Sidebar (40%) */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-5 shadow-sm" id="verification-current-state">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-3">
              Store Badge Status
            </p>
            <div className="flex items-start gap-3">
              <AruIcon
                name="verification-seal"
                size={22}
                active={badge.visible}
              />
              <div className="min-w-0">
                <h3 className={`text-sm font-extrabold ${
                  badge.visible
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}>
                  {badge.label}
                </h3>
                <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                  {badge.body}
                </p>
              </div>
            </div>

            {/* Status Pills */}
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2.5">
                <span className="text-xs text-on-surface-variant">Verification Status</span>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  status?.verificationStatus === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : status?.verificationStatus === 'REJECTED'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                      : status?.verificationStatus === 'PENDING' || status?.verificationStatus === 'IN_REVIEW'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
                  {statusDisplayLabel}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2.5">
                <span className="text-xs text-on-surface-variant">Attempt Number</span>
                <span className="text-xs font-bold text-on-surface">
                  {status?.verificationAttemptNumber ?? 0} attempt(s)
                </span>
              </div>

              {/* Reminders Toggle Switch */}
              <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2.5">
                <div>
                  <span className="text-xs text-on-surface-variant font-medium">Email Reminders</span>
                  <p className="text-[10px] text-on-surface-variant/70">Nudge updates when action is required</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleNudgePreference(!(status?.nudgeOptOut ?? false))}
                  disabled={saving}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    status?.nudgeOptOut
                      ? 'bg-surface-container-high'
                      : 'bg-primary'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      status?.nudgeOptOut ? 'translate-x-0' : 'translate-x-4'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <span className="text-xs font-medium text-on-surface-variant">Reapply Lockout</span>
                <div className={`rounded-xl border p-3 ${
                  status?.cooldownRemainingDays
                    ? 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'
                    : 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                }`}>
                  <p className={`text-xs font-semibold ${
                    status?.cooldownRemainingDays ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-800 dark:text-emerald-300'
                  }`}>
                    {status?.cooldownRemainingDays
                      ? cooldownRemainingText ?? `${status.cooldownRemainingDays} day(s)`
                      : 'No active lockout'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Main Section (60%) */}
        <div className="space-y-4 lg:col-span-6">
          {/* Next Action Bento Card */}
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-5 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full pointer-events-none"></div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">
              Next Recommended Action
            </p>
            <h3 className="text-base font-bold text-on-surface">
              {heroPrimaryLabel}
            </h3>
            <p className="mt-1.5 text-xs text-on-surface-variant leading-relaxed">
              {nextActionBody}
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <Button onClick={handlePrimaryAction} disabled={physicalPending && !visit && appointment !== 'error'} className="rounded-xl px-5 shadow-sm">
                {heroPrimaryLabel}
              </Button>
              {status &&
              (status.verificationStatus === 'PENDING' ||
                status.verificationStatus === 'IN_REVIEW' ||
                status.verificationStatus === 'ADDITIONAL_INFO_REQUESTED') ? (
                <Button
                  variant="ghost"
                  onClick={() => void handleCancel()}
                  disabled={saving}
                  className="rounded-xl"
                >
                  Cancel request
                </Button>
              ) : null}
            </div>
          </div>

          {/* Verification Checklist */}
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-3">
              Verification Flow Checklist
            </p>
            <ol className="space-y-3">
              {VERIFICATION_CHECKLIST.map((item) => {
                const isDone = currentStep >= item.doneFrom;
                const isActive = !isDone && currentStep === item.activeAt;
                return (
                  <li key={item.step} className="flex items-start gap-3">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        isDone
                          ? 'bg-primary text-on-primary'
                          : isActive
                            ? 'bg-primary/15 text-primary ring-1 ring-primary/40'
                            : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {isDone ? '✓' : item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-on-surface">
                        {item.step}. {item.title}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">{item.body}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

        </div>
      </section>

      {/* History Log Section */}
      {(status.latestAttempt?.submittedAt || status.verificationSubmittedAt) && (
        <section aria-label="Submission receipt" className="rounded-2xl bg-surface-container-lowest p-5 space-y-3">
          <h2 className="font-bold text-on-surface">Latest submission receipt</h2>
          <p className="text-sm text-on-surface-variant">Attempt {status.latestAttempt?.attemptNumber ?? status.verificationAttemptNumber} · Submitted {formatDisplayDateTime(status.latestAttempt?.submittedAt ?? status.verificationSubmittedAt!)}</p>
          <p className="text-sm">Current status: {verificationStatusLabel(status.verificationStatus)}</p>
          {status.latestAttempt?.submittedEvidence ? (
            <ul className="space-y-1 text-sm">{status.latestAttempt.submittedEvidence.map((item) => <li key={item}>{EVIDENCE_LABELS[item] ?? 'Submitted evidence'}</li>)}</ul>
          ) : <p className="text-sm text-on-surface-variant">Evidence summary is unavailable.</p>}
          <p className="text-xs text-on-surface-variant">This receipt records submission, not approval. Store availability and order eligibility are separate.</p>
        </section>
      )}
      <VerificationHistoryPanel attempts={status?.attemptHistory ?? []} />

      {physicalPending && visit ? (
        <VisitScheduleModal
          visit={visit}
          open={visitOpen}
          onClose={closeVisit}
          onChanged={refreshVisit}
        />
      ) : null}
    </div>
  );
}
