import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flag } from 'lucide-react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import AuthRequiredPrompt from '@/components/auth/AuthRequiredPrompt';
import { toast } from 'sonner';
import Modal from '@/components/ui/Modal';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { contentIntegrityApi } from '@/api/AdminApi';
import { unwrapApiResponse } from '@/types/auth';
import type {
  ContentReportReasonCode,
  ContentReportTargetType,
  ContentReasonOption,
} from '@/types/admin';

interface ReportContentButtonProps {
  targetType: ContentReportTargetType;
  targetId: string;
  mediaId?: string | null;
  label?: string;
  className?: string;
}

const ReportContentForm: React.FC<ReportContentButtonProps & { isAuthenticated: boolean }> = ({
  targetType,
  targetId,
  mediaId,
  label = 'Report',
  className,
  isAuthenticated,
}) => {
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [open, setOpen] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [reasons, setReasons] = useState<Array<{ value: string; label: string }>>([]);
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedValidReason = reasons.some((reason) => reason.value === reasonCode);

  useEffect(() => {
    let mounted = true;
    if (!open || !isAuthenticated || reasons.length > 0) return;

    contentIntegrityApi.getReportReasonCodes()
      .then((response) => {
        if (!mounted || !active.current) return;
        const payload = unwrapApiResponse<ContentReasonOption<ContentReportReasonCode>[]>(
          response.data as any,
        );
        setReasons(payload.map((reason) => ({ value: reason.code, label: reason.label })));
      })
      .catch(() => {
        if (mounted && active.current) setError('Report reasons are unavailable right now.');
      });

    return () => {
      mounted = false;
    };
  }, [open, isAuthenticated, reasons.length]);

  const submitReport = async () => {
    if (!active.current) return;
    if (!isAuthenticated) {
      setOpen(false);
      setShowAuthPrompt(true);
      return;
    }
    if (submitting || submitted) return;
    if (!selectedValidReason) {
      setError('Select a report reason.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await contentIntegrityApi.reportContent({
        targetType,
        targetId,
        mediaId: mediaId ?? undefined,
        reasonCode: reasonCode as ContentReportReasonCode,
        note: note.trim() || undefined,
      });
      if (!active.current) return;
      const report = unwrapApiResponse<{ duplicate?: boolean }>(response.data as any);
      setSubmitted(true);
      toast.success(report?.duplicate ? 'Report already submitted' : 'Report submitted');
    } catch (err: any) {
      if (active.current) setError(err?.response?.data?.message || 'Unable to submit report.');
    } finally {
      if (active.current) setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isAuthenticated) setOpen(true);
          else setShowAuthPrompt(true);
        }}
        disabled={submitted}
        className={className}
      >
        <Flag size={14} />
        {submitted ? 'Reported' : label}
      </button>
      <AuthRequiredPrompt
        isOpen={showAuthPrompt && !isAuthenticated}
        onClose={() => setShowAuthPrompt(false)}
        title="Sign in to report content"
        description="Sign in to send a report to ARU for review."
      />
      <Modal open={open && isAuthenticated} onClose={() => setOpen(false)} title="Report content" size="md" backdropStyle="light">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Send this product or design media to ARU review. Reports do not remove content automatically.
          </p>
          <UniversalSelect
            label="Reason"
            value={reasonCode}
            onChange={(value) => {
              setReasonCode(value);
              setError(null);
            }}
            options={reasons}
            placeholder="Select a reason"
            error={error ?? undefined}
            selectedAllowWrap
            optionAllowWrap
          />
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Optional details"
            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:ring-2 focus:ring-purple-400/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
          />
          {submitted && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
              Thanks. This report is now in the review queue.
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.08]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => void submitReport()}
              disabled={!isAuthenticated || !selectedValidReason || submitting || submitted}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? 'Reporting...' : 'Submit report'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};

// A report draft belongs to one actor and one exact target/media. Remount the
// form at that boundary so private notes and late responses cannot cross it.
const ReportContentButton: React.FC<ReportContentButtonProps> = (props) => {
  const authenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const actorId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const isAuthenticated = Boolean(authenticated && actorId);
  const scope = JSON.stringify([isAuthenticated ? actorId : null, props.targetType, props.targetId, props.mediaId ?? null]);
  return <ReportContentForm key={scope} {...props} isAuthenticated={isAuthenticated} />;
};

export default ReportContentButton;
