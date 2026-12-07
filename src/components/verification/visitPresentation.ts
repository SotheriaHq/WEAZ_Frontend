import type {
  PhysicalVerificationMode,
  PhysicalVerificationStatus,
  PhysicalVerificationSummary,
} from '@/api/PhysicalVerificationApi';


export const PANEL =
  'rounded-2xl border border-black/[0.07] bg-white/80 dark:border-white/10 dark:bg-white/[0.03]';

export const INSET = 'rounded-xl bg-black/[0.03] dark:bg-white/[0.04]';

export const ROW_DIVIDER = 'divide-y divide-black/[0.06] dark:divide-white/[0.07]';

export const FIELD_LABEL =
  'text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400';

export const CHIP_BASE =
  'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-semibold';

export const VISIT_STATUS_LABEL: Record<PhysicalVerificationStatus, string> = {
  PENDING_ASSIGNMENT: 'Unassigned',
  ASSIGNED: 'Assigned',
  SCHEDULE_PROPOSED: 'Awaiting brand',
  SCHEDULE_CONFIRMED: 'Scheduled',
  RESCHEDULE_REQUESTED: 'Reschedule asked',
  VISIT_COMPLETED: 'Evidence',
  ON_HOLD: 'Postponed',
  PASSED: 'Passed',
  FAILED: 'Failed',
  DECLINED: 'Declined',
};

export const VISIT_STATUS_TONE: Record<PhysicalVerificationStatus, string> = {
  PENDING_ASSIGNMENT:
    'bg-slate-500/10 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  ASSIGNED: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  SCHEDULE_PROPOSED: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  SCHEDULE_CONFIRMED: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  RESCHEDULE_REQUESTED: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  VISIT_COMPLETED: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  ON_HOLD: 'bg-slate-500/10 text-slate-600 dark:bg-white/10 dark:text-slate-300',
  PASSED: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  FAILED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  DECLINED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const VIDEO_CALL_HEADLINE: Partial<
  Record<PhysicalVerificationStatus, { title: string; body: string }>
> = {
  PENDING_ASSIGNMENT: {
    title: 'Your video call is being arranged',
    body: 'You chose a live video call. Someone will send you call times and a link shortly.',
  },
  ASSIGNED: {
    title: 'Your video call is being arranged',
    body: 'You chose a live video call. Someone will send you call times and a link shortly.',
  },
  SCHEDULE_PROPOSED: {
    title: 'Choose a time for your video call',
    body: 'Pick one of the times below, ask for a different one of them, or decline.',
  },
  SCHEDULE_CONFIRMED: {
    title: 'Your video call is scheduled',
    body: 'Join from the link below at that time. Show your workstation, your tools and your work — the reviewer takes screenshots as proof.',
  },
  RESCHEDULE_REQUESTED: {
    title: 'Waiting on a reply to your new time',
    body: 'We have asked the reviewer about the call time you chose.',
  },
  ON_HOLD: {
    title: 'Your video call is postponed',
    body: 'No time is set yet. New call times will be offered here.',
  },
  VISIT_COMPLETED: {
    title: 'Your video call is being written up',
    body: 'The reviewer is recording what they saw on the call.',
  },
};

export const brandVisitHeadline = (
  status: PhysicalVerificationStatus,
  mode: PhysicalVerificationMode = 'IN_PERSON',
): { title: string; body: string } => {
  const video = mode === 'VIDEO_CALL' ? VIDEO_CALL_HEADLINE[status] : undefined;
  if (video) return video;
  switch (status) {
    case 'PENDING_ASSIGNMENT':
    case 'ASSIGNED':
      return {
        title: 'A verification visit is being arranged',
        body: 'Your documents were accepted. Someone will offer you times shortly.',
      };
    case 'SCHEDULE_PROPOSED':
      return {
        title: 'Choose a time for your visit',
        body: 'Pick one of the times below, ask for a different one of them, or decline.',
      };
    case 'SCHEDULE_CONFIRMED':
      return {
        title: 'Your visit is scheduled',
        body: 'Have your workspace, packaging and branding ready to show.',
      };
    case 'RESCHEDULE_REQUESTED':
      return {
        title: 'Waiting on a reply to your new time',
        body: 'We have asked the reviewer about the time you chose.',
      };
    case 'ON_HOLD':
      return {
        title: 'Your visit is postponed',
        body: 'No date is set yet. New times will be offered here.',
      };
    case 'VISIT_COMPLETED':
      return {
        title: 'Your visit is being written up',
        body: 'The reviewer is recording what they found.',
      };
    case 'PASSED':
      return {
        title: 'Your brand is verified',
        body: 'The visit passed and your badge is active.',
      };
    case 'FAILED':
      return {
        title: 'The visit did not pass',
        body: 'You can start a new verification attempt.',
      };
    case 'DECLINED':
      return {
        title: 'The visit was declined',
        body: 'Verification did not complete. A new attempt starts from the beginning.',
      };
    default:
      return { title: 'Verification visit', body: '' };
  }
};

export const formatSlot = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const visitNeedsAgent = (row: PhysicalVerificationSummary): boolean =>
  row.status === 'PENDING_ASSIGNMENT' ||
  row.status === 'ASSIGNED' ||
  row.status === 'RESCHEDULE_REQUESTED' ||
  row.status === 'VISIT_COMPLETED' ||
  row.status === 'ON_HOLD';
