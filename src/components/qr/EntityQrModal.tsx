import React, { useEffect, useId, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import BrandedQRCode from './BrandedQRCode';
import { shareOrCopyLink } from '@/utils/publicLinks';
import { downloadQrPng } from '@/utils/qrExport';
import { sanitizeQrFilename } from '@/utils/qrFilename';

export interface EntityQrModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  url: string;
  downloadFileName: string;
  logoUrl?: string | null;
  logoFileId?: string | null;
  username?: string | null;
  usernameInside?: boolean;
}

export const EntityQrModal: React.FC<EntityQrModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  url,
  downloadFileName,
  logoUrl,
  logoFileId,
  username,
  usernameInside = false,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLElement | null>(null);
  const qrRootRef = useRef<HTMLDivElement | null>(null);
  const normalizedFileName = useMemo(
    () => sanitizeQrFilename(downloadFileName),
    [downloadFileName],
  );

  useFocusTrap({ active: open, containerRef: panelRef, onEscape: onClose });

  useEffect(() => {
    if (!open) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied.');
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  const handleShare = async () => {
    await shareOrCopyLink({
      url,
      title,
      text: subtitle,
      successMessage: 'Link copied.',
      errorMessage: 'Unable to share this link.',
    });
  };

  const handleDownload = () => {
    if (!downloadQrPng(qrRootRef.current, normalizedFileName)) {
      toast.error('Unable to export QR right now.');
    }
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-layer-modal flex items-center justify-center p-4">
        <button
          type="button"
          className="absolute inset-0 z-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
          aria-label="Close QR code modal"
        />

        <section
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[2rem] border border-gray-200/70 bg-white/95 p-4 shadow-2xl dark:border-white/10 dark:bg-zinc-950/95 sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 id={titleId} className="text-base font-semibold text-gray-900 dark:text-white sm:text-lg">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-base text-gray-900 transition hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-white/10"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <div className="mt-2 grid place-items-center">
            <BrandedQRCode
              ref={qrRootRef}
              value={url}
              logo={{ url: logoUrl, fileId: logoFileId }}
              username={username}
              previewSize={270}
              exportSize={960}
              compactProfile
              usernameInside={usernameInside}
            />
          </div>

          <p className="mt-2 truncate text-center text-xs font-semibold text-gray-700 dark:text-gray-200" title={url}>
            {url}
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200/80 bg-white px-2 py-2 text-xs font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10 sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-3 sm:text-sm"
            >
              <span aria-hidden="true">🔗</span>
              Copy
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200/80 bg-white px-2 py-2 text-xs font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10 sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-3 sm:text-sm"
            >
              <span aria-hidden="true">↗️</span>
              Share
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-2 py-2 text-xs font-semibold text-black transition hover:bg-emerald-400 sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-3 sm:text-sm"
            >
              <span aria-hidden="true">⬇️</span>
              Save
            </button>
          </div>
        </section>
      </div>
    </OverlayPortal>
  );
};

export default EntityQrModal;
