import { useEffect, useCallback, useRef, useContext } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { createPortal } from 'react-dom';
import { OverlayPortal, OverlayIsolationScope } from '@/components/ui/OverlayPortal';
import useSignedFileUrl from '@/hooks/useSignedFileUrl';
import MediaRenderer from '@/components/media/MediaRenderer';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useScrollLock } from '@/hooks/useScrollLock';

interface MediaItem {
  id: string;
  url: string;
  type?: string;
}

interface ImageLightboxProps {
  images: MediaItem[];
  currentIndex: number;
  productName: string;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSelectIndex: (index: number) => void;
}

function LightboxImage({ media, alt }: { media: MediaItem; alt: string }) {
  const fileId = typeof media.id === 'string' && 
    !media.id.startsWith('img-') && 
    !media.id.startsWith('thumb-') && 
    !media.url?.startsWith('http') 
    ? media.id 
    : undefined;
  const { url: signedUrl } = useSignedFileUrl(fileId, media.url);

  return (
    <MediaRenderer
      kind="image"
      src={signedUrl || ''}
      alt={alt}
      className="pointer-events-none select-none"
      mediaClassName="pointer-events-none select-none"
      maxHeightClassName="max-h-full"
      maxWidthClassName="max-w-full"
    />
  );
}

function LightboxThumbnail({ 
  media, 
  alt, 
  isActive, 
  onClick 
}: { 
  media: MediaItem; 
  alt: string; 
  isActive: boolean;
  onClick: () => void;
}) {
  const fileId = typeof media.id === 'string' && 
    !media.id.startsWith('img-') && 
    !media.id.startsWith('thumb-') && 
    !media.url?.startsWith('http') 
    ? media.id 
    : undefined;
  const { url: signedUrl } = useSignedFileUrl(fileId, media.url);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        relative min-w-[70px] h-[70px] md:min-w-[80px] md:h-[80px] rounded-lg overflow-hidden border-2 transition-all
        ${isActive 
          ? 'border-transparent scale-105' 
          : 'border-transparent'}
      `}
    >
      <MediaRenderer
        kind="image"
        src={signedUrl || ''}
        alt={alt}
        fit="contain"
        className="h-full w-full"
      />
      {isActive && <div className="absolute inset-0 bg-calm-tint" />}
    </button>
  );
}

export default function ImageLightbox({
  images,
  currentIndex,
  productName,
  onClose,
  onPrevious,
  onNext,
  onSelectIndex,
}: ImageLightboxProps) {
  const isolationScope = useContext(OverlayIsolationScope);
  useOverlayBackClose(true, onClose);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap({active: true, containerRef: dialogRef, onEscape: onClose, initialFocusSelector: '[aria-label="Close lightbox"]', preventFocusScroll: true});
  useScrollLock(true, false);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowLeft':
        onPrevious();
        break;
      case 'ArrowRight':
        onNext();
        break;
    }
  }, [onPrevious, onNext]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      const startX = touchStartXRef.current;
      const startY = touchStartYRef.current;
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      if (startX === null || startY === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) onNext();
      else onPrevious();
    },
    [onNext, onPrevious],
  );

  const currentImage = images[currentIndex];
  if (!currentImage) return null;

  const lightboxContent = (
    <div 
      className="fixed inset-0 z-layer-modal flex flex-col items-center justify-between bg-black/95 backdrop-blur-md p-4 md:p-8"
      ref={dialogRef}
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-label="Image lightbox"
    >
      {/* Top Navigation Bar */}
      <div className="w-full flex items-center justify-between z-50">
        <div className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage flex items-center gap-4 px-4 py-2 rounded-full">
          <span className="text-white/75 text-sm font-medium tracking-wider">
            {currentIndex + 1} / {images.length}
          </span>
          <div className="h-4 w-[1px] bg-white/20" />
          <h2 className="text-white text-sm font-semibold [overflow-wrap:anywhere] max-w-[200px] md:max-w-[300px]">
            {productName}
          </h2>
        </div>
        <button 
          type="button"
          onClick={onClose}
          className="wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive size-12 rounded-full flex items-center justify-center group"
          aria-label="Close lightbox"
        >
          <X className="text-white transition-transform group-hover:rotate-90" size={20} />
        </button>
      </div>

      {/* Main Content Area */}
      <div
        className="relative flex flex-1 items-center justify-center w-full max-w-7xl mx-auto my-6 group"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: 'pan-y' }}
      >
        {/* Left Arrow — always visible (touch devices have no :hover) */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={onPrevious}
            className="wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive absolute left-0 z-10 size-12 md:size-14 rounded-full flex items-center justify-center -translate-x-2 md:-translate-x-8 opacity-85 hover:opacity-100 focus:opacity-100"
            aria-label="Previous image"
          >
            <ChevronLeft className="text-white" size={28} />
          </button>
        )}

        {/* Main Image Container */}
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-xl max-h-[60vh] md:max-h-[70vh]">
          <LightboxImage media={currentImage} alt={`${productName} - Image ${currentIndex + 1}`} />
        </div>

        {/* Right Arrow — always visible (touch devices have no :hover) */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={onNext}
            className="wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive absolute right-0 z-10 size-12 md:size-14 rounded-full flex items-center justify-center translate-x-2 md:translate-x-8 opacity-85 hover:opacity-100 focus:opacity-100"
            aria-label="Next image"
          >
            <ChevronRight className="text-white" size={28} />
          </button>
        )}

        {/* Preload every other gallery image (resolves its signed URL + decodes
            it off-screen) so arrow/swipe/thumbnail navigation swaps to an
            already-ready image instead of stalling on a fresh fetch. */}
        {images.length > 1 && (
          <div aria-hidden className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
            {images.map((img, idx) =>
              idx === currentIndex ? null : (
                <LightboxImage key={`preload-${img.id || idx}`} media={img} alt="" />
              ),
            )}
          </div>
        )}
      </div>

      {/* Bottom Thumbnail Strip */}
      <div className="w-full max-w-4xl">
        <div className="flex flex-col items-center gap-4 md:gap-6">
          {/* Thumbnails */}
          {images.length > 1 && (
            <div className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage flex gap-3 md:gap-4 p-2 rounded-2xl overflow-x-auto scrollbar-none scroll-smooth">
              {images.map((img, idx) => (
                <LightboxThumbnail
                  key={img.id || idx}
                  media={img}
                  alt={`Thumbnail ${idx + 1}`}
                  isActive={idx === currentIndex}
                  onClick={() => onSelectIndex(idx)}
                />
              ))}
            </div>
          )}

          {/* Footer Hint */}
          <div className="hidden md:flex items-center gap-3 text-white/40 text-[10px] tracking-[0.2em] uppercase font-bold">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[9px]">ESC</kbd>
              <span>to close</span>
            </span>
            <span className="size-1 bg-white/20 rounded-full" />
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 bg-white/10 rounded text-[9px]">←</kbd>
              <kbd className="px-1 py-0.5 bg-white/10 rounded text-[9px]">→</kbd>
              <span>navigate</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return isolationScope ? <OverlayPortal>{lightboxContent}</OverlayPortal> : createPortal(lightboxContent, document.body);
}
