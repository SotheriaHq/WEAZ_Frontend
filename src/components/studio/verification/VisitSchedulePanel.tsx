import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  physicalVerificationApi,
  VISIT_OFFER_SUPERSEDED,
  type BrandVisitView,
  type PhysicalVerificationBrandResponse,
  type VisitWindowInput,
} from '@/api/PhysicalVerificationApi';
import useCachedResource from '@/hooks/useCachedResource';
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
  CHIP_BASE,
  FIELD_LABEL,
  formatWindow,
  INSET,
  PANEL,
  VISIT_STATUS_LABEL,
  VISIT_STATUS_TONE,
  visitMethodLabel,
} from '@/components/verification/visitPresentation';

export const BRAND_VISIT_QUERY_KEY = ['verification', 'visit', 'me'] as const;
export const VISIT_PANEL_ID = 'verification-visit';

type Step = 'choose' | 'suggest' | 'decline';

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

interface VisitSchedulePanelProps {
  openSignal?: number;
}

export const VisitSchedulePanel: React.FC<VisitSchedulePanelProps> = ({ openSignal = 0 }) => {
  const {
    data: visit,
    loading,
    refetch,
  } = useCachedResource<BrandVisitView | null>({
    queryKey: [...BRAND_VISIT_QUERY_KEY],
    queryFn: () => physicalVerificationApi.mine(),
  });

  const [dialogStep, setDialogStep] = useState<Step | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [suggestions, setSuggestions] = useState<VisitSlotDraft[]>(() => initialSlotDrafts(1));
  const [suggestAttempted, setSuggestAttempted] = useState(false);
  const [videoNote, setVideoNote] = useState('');
  const [videoOpen, setVideoOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const timeZoneLabel = useMemo(() => localTimeZoneLabel(), []);
  const lastSignal = useRef(openSignal);

  const resetDialog = useCallback(() => {
    setDialogStep(null);
    setSlot(null);
    setNote('');
    setSuggestions(initialSlotDrafts(1));
    setSuggestAttempted(false);
  }, []);

  useEffect(() => {
    if (openSignal === lastSignal.current || !visit) return;
    lastSignal.current = openSignal;
    if (visit.canRespond) setDialogStep('choose');
    else if (visit.canRequestChange) setDialogStep('suggest');
  }, [openSignal, visit]);

  const suggestionCheck = useMemo(
    () =>
      validateSlotDrafts(suggestions, {
        requireEnd: false,
        min: 0,
        subject: 'suggested times',
      }),
    [suggestions],
  );

  const reply = useCallback(
    async (
      response: PhysicalVerificationBrandResponse,
      extra: { selectedSlot?: string; alternatives?: VisitWindowInput[] },
      success: string,
    ) => {
      if (!visit) return;
      setBusy(true);
      try {
        await physicalVerificationApi.reply(visit.id, {
          response,
          ...extra,
          offerVersion: response === 'DECLINED' ? undefined : visit.offerVersion,
          note: note.trim() || undefined,
        });
        await refetch();
        resetDialog();
        toast.success(success);
      } catch (error: any) {
        if (isSuperseded(error)) {
          await refetch();
          setSlot(null);
          setDialogStep('choose');
        }
        toast.error(errorMessage(error, 'Could not send your answer. Try again.'));
      } finally {
        setBusy(false);
      }
    },
    [note, refetch, resetDialog, visit],
  );

  const askForVideoCall = useCallback(async () => {
    if (!visit) return;
    setBusy(true);
    try {
      await physicalVerificationApi.requestVideoCall(visit.id, videoNote.trim() || undefined);
      await refetch();
      setVideoOpen(false);
      setVideoNote('');
      toast.success('Video call requested. Call times and a link will appear here.');
    } catch (error: any) {
      toast.error(errorMessage(error, 'Could not ask for a video call.'));
    } finally {
      setBusy(false);
    }
  }, [refetch, videoNote, visit]);

  if (loading || !visit?.status) return null;

  const isVideoCall = visit.mode === 'VIDEO_CALL';
  const headline = brandVisitHeadline(visit.status, visit.mode);
  const windows = visit.proposedWindows ?? [];
  const actionNeeded = visit.canRespond;
  const method = visitMethodLabel(visit.mode);
  const prepare = PREPARE[visit.mode ?? 'IN_PERSON'];
  const confirmed = visit.status === 'SCHEDULE_CONFIRMED' && Boolean(visit.selectedSlotAt);
  const chosenWindow = windows.find((window) => window.startAt === slot) ?? null;
  const backFromSubStep = () => (visit.canRespond ? setDialogStep('choose') : resetDialog());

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

  return (
    <section
      id={VISIT_PANEL_ID}
      aria-labelledby="verification-visit-title"
      className={`${PANEL} scroll-mt-24 p-4 ${
        actionNeeded ? 'ring-2 ring-amber-400/70 dark:ring-amber-300/50' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={FIELD_LABEL}>
            {isVideoCall ? 'Video call verification' : 'Verification visit'}
          </p>
          <h3
            id="verification-visit-title"
            className="mt-1.5 text-base font-bold text-slate-900 dark:text-white"
          >
            {headline.title}
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{headline.body}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={`${CHIP_BASE} ${
              actionNeeded
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                : VISIT_STATUS_TONE[visit.status]
            }`}
          >
            {actionNeeded ? 'Action needed' : VISIT_STATUS_LABEL[visit.status]}
          </span>
          <span
            className={`${CHIP_BASE} ${
              isVideoCall
                ? 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300'
                : 'bg-black/[0.05] text-slate-700 dark:bg-white/10 dark:text-slate-200'
            }`}
          >
            {method}
          </span>
        </div>
      </div>

      {actionNeeded ? (
        <div className={`${INSET} mt-4 px-3.5 py-3`}>
          <p className={FIELD_LABEL}>
            {windows.length} {windows.length === 1 ? 'time' : 'times'} offered
          </p>
          <ul className="mt-1.5 space-y-1 text-sm text-slate-800 dark:text-slate-200">
            {windows.map((window) => (
              <li key={window.startAt}>{formatWindow(window.startAt, window.endAt)}</li>
            ))}
          </ul>
          <div className={`${ACTION_ROW} mt-3`}>
            <button type="button" className={BTN_PRIMARY} onClick={() => setDialogStep('choose')}>
              Respond to request
            </button>
          </div>
        </div>
      ) : null}

      {visit.offerExpired ? (
        <div className={`${INSET} mt-4 px-3.5 py-3`}>
          <p className="text-sm text-slate-700 dark:text-slate-200">
            The offered times have passed. New times will be offered here, and you will be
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
              <button type="button" className={BTN_QUIET} onClick={() => setDialogStep('suggest')}>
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
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{visit.failureReason}</p>
        </div>
      ) : null}

      {visit.canRequestVideoCall ? (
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
                {windows.length > 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    The offered visit times will be replaced by call times.
                  </p>
                ) : null}
              </div>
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

      {visit.canDecline ? (
        <div className="mt-4 flex justify-end">
          <button type="button" className={LINK_DANGER} onClick={() => setDialogStep('decline')}>
            Decline verification
          </button>
        </div>
      ) : null}

      <Modal
        open={dialogStep !== null}
        onClose={() => {
          if (!busy) resetDialog();
        }}
        size="sm"
        title={
          dialogStep === 'decline'
            ? 'Decline verification?'
            : dialogStep === 'suggest'
              ? confirmed
                ? 'Request a different time'
                : 'Suggest another time'
              : isVideoCall
                ? 'Choose a time for your video call'
                : 'Choose a time for your visit'
        }
      >
        {dialogStep === 'choose' ? (
          <div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {method}. {prepare}
            </p>
            {windows.length ? (
              <fieldset className="mt-4">
                <legend className={FIELD_LABEL}>Offered times</legend>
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
            ) : (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                These times have passed. New times will be offered.
              </p>
            )}
            <Textarea
              className="mt-4"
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
              {!chosenWindow ? (
                <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
                  Choose one of the times above to accept it.
                </p>
              ) : null}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/10">
              {visit.canRequestChange ? (
                <button
                  type="button"
                  className={BTN_QUIET}
                  disabled={busy}
                  onClick={() => setDialogStep('suggest')}
                >
                  None of these work
                </button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No reschedules remain. Choose one of these times, or decline verification.
                </p>
              )}
              {visit.canDecline ? (
                <button
                  type="button"
                  className={LINK_DANGER}
                  disabled={busy}
                  onClick={() => setDialogStep('decline')}
                >
                  Decline verification
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {dialogStep === 'suggest' ? (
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
              Suggest up to {visit.maxAlternatives} times that suit you. The reviewer accepts
              one or offers new times. {visit.remainingReschedules} of {visit.maxReschedules}{' '}
              reschedules left.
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
              <button type="button" className={BTN_QUIET} disabled={busy} onClick={backFromSubStep}>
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

        {dialogStep === 'decline' ? (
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
              <button type="button" className={BTN_QUIET} disabled={busy} onClick={backFromSubStep}>
                Keep verification
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
};

export default VisitSchedulePanel;
