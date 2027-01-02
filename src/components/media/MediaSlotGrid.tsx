import React, { useCallback, useRef, useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import MediaRenderer from './MediaRenderer';
import LocalMediaPreview from './LocalMediaPreview';
import { MuseProgress } from '@/components/loaders/MuseLoader';
import useLongPressSlotDrag, {
  longPressSlotDragTileClass,
} from '@/hooks/useLongPressSlotDrag';
import {
  MEDIA_VIEW_SLOT_OPTIONS,
  normalizeMediaViewSlot,
  type MediaViewSlot,
} from '@/utils/contentIntegrity';

const SLOT_DRAG_MIME = 'application/x-wiez-media-slot';

export interface MediaSlotGridItem {
  id: string;
  url: string;
  kind?: 'image' | 'video';
  isCover?: boolean;
  file?: File;
  progress?: number;
}

export function buildMediaSlotMap(
  items: readonly (MediaSlotGridItem & { viewSlot?: string | null })[],
  maxSlots = 6,
): Map<MediaViewSlot, MediaSlotGridItem> {
  const renderable = MEDIA_VIEW_SLOT_OPTIONS.slice(0, maxSlots).map((option) => option.value);
  const bySlot = new Map<MediaViewSlot, MediaSlotGridItem>();
  const used = new Set<MediaViewSlot>();

  items.forEach((item, index) => {
    let slot = normalizeMediaViewSlot(item.viewSlot, index) as MediaViewSlot;
    if (!renderable.includes(slot) || used.has(slot)) {
      slot = renderable.find((candidate) => !used.has(candidate)) ?? slot;
    }
    used.add(slot);
    bySlot.set(slot, item);
  });

  return bySlot;
}

export const renderableMediaSlots = (maxSlots = 6): MediaViewSlot[] =>
  MEDIA_VIEW_SLOT_OPTIONS.slice(0, maxSlots).map((option) => option.value);

export interface MediaSlotGridProps {
  mediaBySlot: Map<MediaViewSlot, MediaSlotGridItem>;
  maxSlots?: number;
  missingRequiredSlots?: MediaViewSlot[];
  selectedId?: string | null;
  disabled?: boolean;
  canAddMore?: boolean;
  onPickForSlot: (slot: MediaViewSlot) => void;
  onSelect?: (item: MediaSlotGridItem, slot: MediaViewSlot) => void;
  onDelete?: (item: MediaSlotGridItem, slot: MediaViewSlot) => void;
  onSetCover?: (item: MediaSlotGridItem, slot: MediaViewSlot) => void;
  onSlotDrop?: (from: MediaViewSlot, to: MediaViewSlot) => void;
  enabledEmptySlots?: MediaViewSlot[];
  onDropFiles?: (slot: MediaViewSlot, files: File[]) => void;
  className?: string;
  'data-testid'?: string;
}

export const MediaSlotGrid: React.FC<MediaSlotGridProps> = ({
  mediaBySlot,
  maxSlots = 6,
  missingRequiredSlots = [],
  selectedId,
  disabled = false,
  canAddMore = true,
  onPickForSlot,
  onSelect,
  onDelete,
  onSetCover,
  onSlotDrop,
  enabledEmptySlots,
  onDropFiles,
  className,
  'data-testid': dataTestId,
}) => {
  const slots = MEDIA_VIEW_SLOT_OPTIONS.slice(0, maxSlots);
  const reorderable = Boolean(onSlotDrop) && !disabled;
  const acceptsDrops = (reorderable || Boolean(onDropFiles)) && !disabled;

  const [pointerDragSlot, setPointerDragSlot] = useState<MediaViewSlot | null>(null);
  const [pointerOverSlot, setPointerOverSlot] = useState<MediaViewSlot | null>(null);
  const dragSourceSlotRef = useRef<MediaViewSlot | null>(null);

  const swap = useCallback(
    (from: string, to: string) => {
      if (from === to) return;
      onSlotDrop?.(from as MediaViewSlot, to as MediaViewSlot);
    },
    [onSlotDrop],
  );

  const {
    containerRef,
    draggingSlot: touchDraggingSlot,
    overSlot: touchOverSlot,
  } = useLongPressSlotDrag({
    enabled: reorderable,
    canDragSlot: (slot) => mediaBySlot.has(slot as MediaViewSlot),
    onSwap: swap,
  });

  return (
    <div
      ref={containerRef}
      data-testid={dataTestId}
      className={`grid grid-cols-2 gap-3 ${className ?? ''}`}
    >
      {slots.map((slotOption) => {
        const item = mediaBySlot.get(slotOption.value);
        const isMissing =
          slotOption.required && missingRequiredSlots.includes(slotOption.value);
        const isDragging =
          pointerDragSlot === slotOption.value || touchDraggingSlot === slotOption.value;
        const isDragOver =
          pointerOverSlot === slotOption.value || touchOverSlot === slotOption.value;
        const isSelected = Boolean(item && selectedId && item.id === selectedId);
        const isUploading =
          typeof item?.progress === 'number' && item.progress < 100;

        return (
          <div
            key={slotOption.value}
            data-slot={slotOption.value}
            draggable={Boolean(item) && reorderable}
            onDragStart={(event) => {
              if (!reorderable || !item) return;
              dragSourceSlotRef.current = slotOption.value;
              event.dataTransfer.setData(SLOT_DRAG_MIME, slotOption.value);
              event.dataTransfer.setData('text/plain', slotOption.value);
              event.dataTransfer.effectAllowed = 'move';
              setPointerDragSlot(slotOption.value);
            }}
            onDragOver={(event) => {
              if (!acceptsDrops) return;
              event.preventDefault();
              if (dragSourceSlotRef.current) {
                event.dataTransfer.dropEffect = 'move';
              }
              if (pointerDragSlot !== slotOption.value) {
                setPointerOverSlot(slotOption.value);
              }
            }}
            onDragLeave={() => setPointerOverSlot(null)}
            onDragEnd={() => {
              dragSourceSlotRef.current = null;
              setPointerDragSlot(null);
              setPointerOverSlot(null);
            }}
            onDrop={(event) => {
              if (!acceptsDrops) return;
              event.preventDefault();

              const from =
                (event.dataTransfer.getData(SLOT_DRAG_MIME) as MediaViewSlot | '') ||
                dragSourceSlotRef.current;

              dragSourceSlotRef.current = null;
              setPointerDragSlot(null);
              setPointerOverSlot(null);

              if (from) {
                if (reorderable) swap(from, slotOption.value);
                return;
              }

              const droppedFiles = Array.from(event.dataTransfer.files ?? []).filter(
                (file) => file.type.startsWith('image/') || file.type.startsWith('video/'),
              );
              if (droppedFiles.length > 0) {
                onDropFiles?.(slotOption.value, droppedFiles);
              }
            }}
            className={`relative rounded-xl overflow-hidden aspect-[4/3] w-full border transition-all duration-200 group ${
              item && reorderable ? longPressSlotDragTileClass : ''
            } ${
              isDragging
                ? 'border-dashed border-purple-400 opacity-50 scale-95'
                : isDragOver
                  ? 'border-purple-500 bg-purple-500/5 scale-[1.02] shadow-md shadow-purple-500/5'
                  : isSelected
                    ? 'border-[color:var(--text-primary)] ring-2 ring-[color:var(--border-default)]'
                    : isMissing
                      ? 'border-dashed border-purple-500/40 bg-purple-500/5'
                      : 'border-gray-200 dark:border-white/10 surface-subtle'
            } ${
              disabled
                ? 'opacity-60 cursor-not-allowed'
                : item
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-pointer'
            }`}
          >
            {item ? (
              <div
                className="relative h-full w-full"
                onClick={() => onSelect?.(item, slotOption.value)}
              >
                {item.file ? (
                  <LocalMediaPreview
                    kind={item.kind === 'video' ? 'video' : 'image'}
                    src={item.url}
                    file={item.file}
                    alt={`${slotOption.label} media`}
                    className="h-full w-full flex items-center justify-center"
                    mediaClassName="h-full w-full object-cover"
                    maxHeightClassName="max-h-full"
                    maxWidthClassName="max-w-full"
                    controls={false}
                    muted
                    loadingLabel="Preparing..."
                    unavailableLabel="Preview unavailable"
                    diagnosticScope="media-slot-grid"
                  />
                ) : (
                  <MediaRenderer
                    kind={item.kind === 'video' ? 'video' : 'image'}
                    src={item.url}
                    alt={`${slotOption.label} media`}
                    fit="cover"
                    className="h-full w-full"
                    mediaClassName="h-full w-full object-cover"
                  />
                )}

                {isUploading ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white">
                    {/*
                      The percentage was already known here and drawn beside an
                      indeterminate spinner, so the two disagreed: one said
                      "something is happening", the other said how much. The
                      mark fills to the real figure instead.
                    */}
                    <MuseProgress
                      progress={item.progress ?? 0}
                      size={28}
                      tone="current"
                      label="Uploading"
                    />
                  </div>
                ) : null}

                <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm backdrop-blur-md select-none">
                  {item.isCover && (
                    <span className="font-bold text-amber-300">★ Cover •</span>
                  )}
                  <span>{slotOption.label}</span>
                  {slotOption.required && <span className="text-amber-400">*</span>}
                </div>

                {!disabled && !isUploading ? (
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    {onSetCover && !item.isCover ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSetCover(item, slotOption.value);
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white shadow-sm backdrop-blur-md transition-colors hover:bg-amber-500"
                        aria-label={`Set ${slotOption.label} as cover`}
                        title="Set as cover"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {onDelete ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDelete(item, slotOption.value);
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white shadow-sm backdrop-blur-md transition-colors hover:bg-red-500"
                        aria-label={`Remove ${slotOption.label} media`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onPickForSlot(slotOption.value)}
                disabled={
                  !canAddMore ||
                  disabled ||
                  (enabledEmptySlots
                    ? !enabledEmptySlots.includes(slotOption.value)
                    : false)
                }
                className="flex h-full w-full flex-col items-center justify-center p-3 text-center transition-all hover:bg-purple-50/10 disabled:cursor-not-allowed disabled:opacity-50 group-hover:scale-105 dark:hover:bg-purple-500/10"
              >
                <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/10 text-purple-600 transition-transform group-hover:scale-110 dark:text-purple-400">
                  <Plus className="h-4 w-4" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-theme">
                  {slotOption.label}{' '}
                  {slotOption.required && <span className="text-amber-500">*</span>}
                </span>
                <span className="mt-0.5 text-[10px] text-theme-secondary">
                  Tap to upload
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default MediaSlotGrid;
