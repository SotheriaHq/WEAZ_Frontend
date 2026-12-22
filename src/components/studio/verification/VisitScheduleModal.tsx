import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  physicalVerificationApi,
  VISIT_OFFER_SUPERSEDED,
  type BrandVisitView,
  type PhysicalVerificationBrandResponse,
  type VisitWindowInput,
} from '@/api/PhysicalVerificationApi';
import Modal from '@/components/ui/Modal';
import Textarea from '@/components/ui/Textarea';
import VisitSlotFields from '@/components/verification/VisitSlotFields';
import {
  initialSlotDrafts,
  localTimeZoneLabel,
  newSlotDraft,
  validateSlotDrafts,
  type VisitSlotDraft,
} from '@/components/verification/visitWindowForm';
import {
  brandVisitHeadline,
  hasAdminInitiatedBrandVisit,
  CHIP_BASE,
  FIELD_LABEL,
  formatWindow,
  INSET,
  VISIT_STATUS_LABEL,
  VISIT_STATUS_TONE,
  visitMethodLabel,
} from '@/components/verification/visitPresentation';

export const BRAND_VISIT_QUERY_KEY = ['verification', 'visit', 'me'] as const;

type Step = 'overview' | 'suggest' | 'decline';

const ACTION_ROW = 'flex min-h-[40px] flex-wrap items-center gap-2';
const BTN_BASE =
  'inline-flex h-10 min-w-[104px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';
const BTN_PRIMARY = `${BTN_BASE} bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100`;
const BTN_QUIET = `${BTN_BASE} bg-black/[0.05] text-slate-700 hover:bg-black/[0.08] dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/[0.16]`;
const BTN_DANGER = `${BTN_BASE} bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300`;
const LINK_DANGER =
  'text-sm font-semibold text-rose-600 underline-offset-2 hover:underline disabled:opacity-60 dark:text-rose-300';

const PREPARE: Record<'IN_PERSON' | 'VIDEO_CALL', string> = {
  IN_PERSON: 'Have your workspace, tools, packaging and branding ready to show.',
  VIDEO_CALL:
    'Join from a quiet place with good light. Show your workstation, tools and work on camera. The reviewer takes screenshots as proof.',
};

const errorMessage = (error: any, fallback: string): string => {
  const message = error?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' && message ? message : fallback;
};

const isSuperseded = (error: any): boolean =>
  error?.response?.status === 409 &&
  (error?.response?.data?.code === VISIT_OFFER_SUPERSEDED ||
    error?.response?.data?.data?.code === VISIT_OFFER_SUPERSEDED);

interface VisitStepTriggerProps {
  visit: BrandVisitView;
  onOpen: () => void;
}

export const VisitStepTrigger: React.FC<VisitStepTriggerProps> = ({ visit, onOpen }) => {
  const needsBrand = hasAdminInitiatedBrandVisit(visit) && Boolean(visit.canRespond);
  const confirmed = visit.status === 'SCHEDULE_CONFIRMED' && Boolean(visit.selectedSlotAt);
  const waiting = !hasAdminInitiatedBrandVisit(visit) && ['PENDING_ASSIGNMENT', 'ASSIGNED'].includes(visit.status);
  const label = waiting ? 'Waiting' : needsBrand ? 'Choose time' : confirmed ? 'Appointment' : 'Details';
  const method = visit.mode === 'VIDEO_CALL' ? 'video call' : 'verification visit';
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        needsBrand
          ? `Action needed: choose a time for your ${method}`
          : `Open your ${method} details`
      }
      className={`relative inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
        needsBrand
          ? 'bg-amber-400 text-amber-950 shadow-[0_4px_14px_rgba(245,158,11,0.45)] hover:bg-amber-300 motion-safe:animate-attention-beat'
          : 'bg-primary/10 text-primary hover:bg-primary/15'
      }`}
    >
      {needsBrand ? (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
        </span>
      ) : null}
      {label}
    </button>
  );
};

interface VisitScheduleModalProps {
  visit: BrandVisitView;
  open: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export const VisitScheduleModal: React.FC<VisitScheduleModalProps> = ({
  visit,
  open,
  onClose,
  onChanged,
}) => {
  const [step, setStep] = useState<Step>('overview');
  const [slot, setSlot] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [suggestions, setSuggestions] = useState<VisitSlotDraft[]>(() => initialSlotDrafts(1));
  const [suggestAttempted, setSuggestAttempted] = useState(false);
  const [videoNote, setVideoNote] = useState('');
  const [videoOpen, setVideoOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const timeZoneLabel = useMemo(() => localTimeZoneLabel(), []);

  useEffect(() => {
    if (!open) return;
    setStep('overview');
    setSlot(null);
    setNote('');
    setSuggestions(initialSlotDrafts(1));
    setSuggestAttempted(false);
    setVideoOpen(false);
    setVideoNote('');
  }, [open]);

  const suggestionCheck = useMemo(
    () =>
      validateSlotDrafts(suggestions, {
        requireEnd: false,
        min: 0,
        subject: 'suggested times',
      }),
    [suggestions],
  );

  const close = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);

  const reply = useCallback(
    async (
      response: PhysicalVerificationBrandResponse,
      extra: { selectedSlot?: string; alternatives?: VisitWindowInput[] },
      success: string,
    ) => {
      setBusy(true);
      try {
        await physicalVerificationApi.reply(visit.id, {
          response,
          ...extra,
          offerVersion: response === 'DECLINED' ? undefined : visit.offerVersion,
          note: note.trim() || undefined,
        });
        await onChanged();
        toast.success(success);
        onClose();
      } catch (error: any) {
        if (isSuperseded(error)) {
          await onChanged();
          setSlot(null);
          setStep('overview');
        }
        toast.error(errorMessage(error, 'Could not send your answer. Try again.'));
      } finally {
        setBusy(false);
      }
    },
    [note, onChanged, onClose, visit.id, visit.offerVersion],
  );

  const askForVideoCall = useCallback(async () => {
    setBusy(true);
    try {
      await physicalVerificationApi.requestVideoCall(visit.id, videoNote.trim() || undefined);
      await onChanged();
      setVideoOpen(false);
      setVideoNote('');
      toast.success('Video call requested. Call times and a link will be sent to you.');
    } catch (error: any) {
      toast.error(errorMessage(error, 'Could not ask for a video call.'));
    } finally {
      setBusy(false);
    }
  }, [onChanged, videoNote, visit.id]);

  const isVideoCall = visit.mode === 'VIDEO_CALL';
  const adminInitiated = hasAdminInitiatedBrandVisit(visit);
  const waiting = !adminInitiated && ['PENDING_ASSIGNMENT', 'ASSIGNED'].includes(visit.status);
  const headline = waiting ? { title: 'Waiting for the verification team', body: 'Your documents were accepted. The verification team will contact you with appointment options. No action is needed from you yet.' } : brandVisitHeadline(visit.status, visit.mode);
  const windows = visit.proposedWindows ?? [];
  const needsBrand = adminInitiated && Boolean(visit.canRespond);
  const method = visitMethodLabel(visit.mode);
  const prepare = PREPARE[visit.mode ?? 'IN_PERSON'];
  const confirmed = visit.status === 'SCHEDULE_CONFIRMED' && Boolean(visit.selectedSlotAt);
  const chosenWindow = windows.find((window) => window.startAt === slot) ?? null;

  const submitSuggestion = () => {
    setSuggestAttempted(true);
    if (!suggestionCheck.valid) return;
    void reply(
      'RESCHEDULE_REQUESTED',
      { alternatives: suggestionCheck.windows },
      confirmed
        ? 'Your request to move the appointment was sent.'
        : 'Your request was sent. You will be told when a new time is agreed.',
    );
  };

  const title =
    waiting ? headline.title : step === 'decline'
      ? 'Decline verification?'
      : step === 'suggest'
        ? confirmed
          ? 'Request a different time'
          : 'Suggest another time'
        : headline.title;

  return (
    <Modal open={open} onClose={close} size="sm" title={title}>
      {step === 'overview' || waiting ? (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`${CHIP_BASE} ${
                isVideoCall
                  ? 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300'
                  : 'bg-black/[0.05] text-slate-700 dark:bg-white/10 dark:text-slate-200'
              }`}
            >
              {waiting ? 'Verification appointment' : method}
            </span>
            <span
              className={`${CHIP_BASE} ${
                needsBrand
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : VISIT_STATUS_TONE[visit.status]
              }`}
            >
              {waiting ? 'Waiting for team' : needsBrand ? 'Action needed' : VISIT_STATUS_LABEL[visit.status]}
            </span>
          </div>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{headline.body}</p>

          {needsBrand ? (
            <>
              {windows.length ? (
                <fieldset className="mt-4">
                  <legend className={FIELD_LABEL}>
                    {windows.length} {windows.length === 1 ? 'time' : 'times'} offered
                  </legend>
                  <div className="mt-2 grid gap-2">
                    {windows.map((window) => {
                      const selected = slot === window.startAt;
                      return (
                        <label
                          key={window.startAt}
                          className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
                            selected
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-black/[0.04] text-slate-700 hover:bg-black/[0.07] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="visit-time"
                            className="h-4 w-4"
                            value={window.startAt}
                            checked={selected}
                            disabled={busy}
                            onChange={() => setSlot(window.startAt)}
                          />
                          {formatWindow(window.startAt, window.endAt)}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : null}
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{prepare}</p>
              <Textarea
                className="mt-3"
                label="Note for the reviewer"
                rows={2}
                maxLength={500}
                value={note}
                disabled={busy}
                placeholder="Optional. For example, directions to your workspace."
                onChange={(event) => setNote(event.target.value)}
              />
              <div className={`${ACTION_ROW} mt-1`}>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  disabled={busy || !chosenWindow}
                  onClick={() => {
                    if (!chosenWindow) return;
                    void reply(
                      'AGREED',
                      { selectedSlot: chosenWindow.startAt },
                      `Booked for ${formatWindow(chosenWindow.startAt, chosenWindow.endAt)}.`,
                    );
                  }}
                >
                  {busy ? 'Saving…' : 'Accept this time'}
                </button>
                {visit.canRequestChange ? (
                  <button
                    type="button"
                    className={BTN_QUIET}
                    disabled={busy}
                    onClick={() => setStep('suggest')}
                  >
                    None of these work
                  </button>
                ) : null}
              </div>
              {!chosenWindow ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400" role="status">
                  Choose one of the times above to accept it.
                </p>
              ) : null}
              {!visit.canRequestChange ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  No reschedules remain. Choose one of these times, or decline verification.
                </p>
              ) : null}
            </>
          ) : null}

          {visit.offerExpired ? (
            <div className={`${INSET} mt-4 px-3.5 py-3`}>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                The offered times have passed. New times will be offered, and you will be
                notified.
              </p>
            </div>
          ) : null}

          {confirmed ? (
            <div className={`${INSET} mt-4 px-3.5 py-3`}>
              <p className={FIELD_LABEL}>{isVideoCall ? 'Your video call' : 'Your appointment'}</p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {formatWindow(visit.selectedSlotAt, visit.selectedSlotEndAt)}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{prepare}</p>
              <div className={`${ACTION_ROW} mt-3`}>
                {isVideoCall && visit.meetingUrl ? (
                  <a
                    href={visit.meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={BTN_PRIMARY}
                  >
                    Join the call
                  </a>
                ) : null}
                {visit.canRequestChange ? (
                  <button type="button" className={BTN_QUIET} onClick={() => setStep('suggest')}>
                    Request a different time
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {visit.status === 'RESCHEDULE_REQUESTED' && visit.brandProposedWindows.length ? (
            <div className={`${INSET} mt-4 px-3.5 py-3`}>
              <p className={FIELD_LABEL}>Times you suggested</p>
              <ul className="mt-1.5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
                {visit.brandProposedWindows.map((window) => (
                  <li key={window.startAt}>{formatWindow(window.startAt, window.endAt)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {visit.status === 'FAILED' && visit.failureReason ? (
            <div className={`${INSET} mt-4 px-3.5 py-3`}>
              <p className={FIELD_LABEL}>Reason</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                {visit.failureReason}
              </p>
            </div>
          ) : null}

          {adminInitiated && visit.canRequestVideoCall ? (
            <div className={`${INSET} mt-4 px-3.5 py-3`}>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Prefer a video call?
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                On the free plan you can verify on a live video call instead of a visit.
              </p>
              {videoOpen ? (
                <>
                  <Textarea
                    className="mt-3"
                    label="Anything to add?"
                    rows={2}
                    maxLength={500}
                    value={videoNote}
                    disabled={busy}
                    placeholder="Optional"
                    onChange={(event) => setVideoNote(event.target.value)}
                  />
                  <div className={`${ACTION_ROW} mt-1`}>
                    <button
                      type="button"
                      className={BTN_PRIMARY}
                      disabled={busy}
                      onClick={() => void askForVideoCall()}
                    >
                      {busy ? 'Saving…' : 'Ask for a video call'}
                    </button>
                    <button
                      type="button"
                      className={BTN_QUIET}
                      disabled={busy}
                      onClick={() => setVideoOpen(false)}
                    >
                      Back
                    </button>
                  </div>
                  {windows.length > 0 ? (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      The offered visit times will be replaced by call times.
                    </p>
                  ) : null}
                </>
              ) : (
                <div className={`${ACTION_ROW} mt-3`}>
                  <button type="button" className={BTN_QUIET} onClick={() => setVideoOpen(true)}>
                    I'd prefer a video call
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {adminInitiated && visit.canDecline ? (
            <div className="mt-4 flex justify-end border-t border-black/[0.06] pt-3 dark:border-white/10">
              <button
                type="button"
                className={LINK_DANGER}
                disabled={busy}
                onClick={() => setStep('decline')}
              >
                Decline verification
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 'suggest' && !waiting ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submitSuggestion();
          }}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {confirmed
              ? `Your booked time (${formatWindow(visit.selectedSlotAt, visit.selectedSlotEndAt)}) will be released.`
              : 'The offered times will be set aside.'}{' '}
            Suggest up to {visit.maxAlternatives} times that suit you. The reviewer accepts one or
            offers new times. {visit.remainingReschedules} of {visit.maxReschedules} reschedules
            left.
          </p>
          <div className="mt-4">
            <VisitSlotFields
              drafts={suggestions}
              errors={suggestionCheck.rows}
              showErrors={suggestAttempted}
              withEnd={false}
              minRows={1}
              maxRows={visit.maxAlternatives}
              disabled={busy}
              optionNoun="Suggested time"
              timeZoneLabel={timeZoneLabel}
              onChange={setSuggestions}
              onAdd={() => setSuggestions((prev) => [...prev, newSlotDraft()])}
            />
          </div>
          <Textarea
            className="mt-4"
            label="Note for the reviewer"
            rows={2}
            maxLength={500}
            value={note}
            disabled={busy}
            placeholder="Optional. For example, weekday mornings work best."
            onChange={(event) => setNote(event.target.value)}
          />
          <div className={`${ACTION_ROW} mt-1`}>
            <button type="submit" className={BTN_PRIMARY} disabled={busy}>
              {busy ? 'Sending…' : 'Send request'}
            </button>
            <button
              type="button"
              className={BTN_QUIET}
              disabled={busy}
              onClick={() => setStep('overview')}
            >
              Back
            </button>
          </div>
          {suggestAttempted && !suggestionCheck.valid ? (
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-300" role="status">
              Fix the times marked in red, or clear them to send without a suggestion.
            </p>
          ) : null}
        </form>
      ) : null}

      {step === 'decline' && !waiting ? (
        <div>
          <div className="rounded-xl bg-rose-500/10 px-3.5 py-3 text-sm text-rose-800 dark:text-rose-200">
            <p className="font-semibold">This is different from changing a time.</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>Your current verification attempt ends now.</li>
              <li>Your brand will not get the verified badge from this attempt.</li>
              <li>To be verified later, you apply again from the start.</li>
            </ul>
          </div>
          <Textarea
            className="mt-4"
            label="Reason"
            rows={2}
            maxLength={500}
            value={note}
            disabled={busy}
            placeholder="Optional. Helps us improve."
            onChange={(event) => setNote(event.target.value)}
          />
          <div className={`${ACTION_ROW} mt-1`}>
            <button
              type="button"
              className={BTN_DANGER}
              disabled={busy}
              onClick={() => void reply('DECLINED', {}, 'Verification declined.')}
            >
              {busy ? 'Saving…' : 'Decline verification'}
            </button>
            <button
              type="button"
              className={BTN_QUIET}
              disabled={busy}
              onClick={() => setStep('overview')}
            >
              Keep verification
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
};

export default VisitScheduleModal;
