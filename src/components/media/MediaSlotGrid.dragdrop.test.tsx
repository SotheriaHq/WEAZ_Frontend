import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MediaSlotGrid, { type MediaSlotGridItem } from './MediaSlotGrid';
import type { MediaViewSlot } from '@/utils/contentIntegrity';

const SLOT_DRAG_MIME = 'application/x-wiez-media-slot';

const imageFile = () => new File(['x'], 'image.png', { type: 'image/png' });

const makeDataTransfer = (files: File[] = []) => {
  const data: Record<string, string> = {};
  return {
    files,
    get types() {
      return Object.keys(data);
    },
    getData: (type: string) => data[type] ?? '',
    setData: (type: string, value: string) => {
      data[type] = value;
    },
    effectAllowed: 'none',
    dropEffect: 'none',
  };
};

const mediaBySlot = new Map<MediaViewSlot, MediaSlotGridItem>([
  ['FRONT', { id: 'front-1', url: 'https://cdn.test/front.jpg', kind: 'image' }],
  ['BACK', { id: 'back-1', url: 'https://cdn.test/back.jpg', kind: 'image' }],
]);

const renderGrid = (
  overrides: Partial<React.ComponentProps<typeof MediaSlotGrid>> = {},
) => {
  const onSlotDrop = vi.fn();
  const onDropFiles = vi.fn();
  const onPickForSlot = vi.fn();

  const { container } = render(
    <MediaSlotGrid
      mediaBySlot={mediaBySlot}
      onPickForSlot={onPickForSlot}
      onSlotDrop={onSlotDrop}
      onDropFiles={onDropFiles}
      {...overrides}
    />,
  );

  const tile = (slot: string) =>
    container.querySelector(`[data-slot="${slot}"]`) as HTMLElement;

  return { onSlotDrop, onDropFiles, tile };
};

describe('MediaSlotGrid drop routing', () => {
  it('reorders when the drag started on a tile, even though the browser attached a file', () => {
    const { onSlotDrop, onDropFiles, tile } = renderGrid();
    const dataTransfer = makeDataTransfer([imageFile()]);

    fireEvent.dragStart(tile('FRONT'), { dataTransfer });
    fireEvent.drop(tile('BACK'), { dataTransfer });

    expect(onSlotDrop).toHaveBeenCalledWith('FRONT', 'BACK');
    expect(onDropFiles).not.toHaveBeenCalled();
  });

  it('records the source slot under a type the browser cannot forge', () => {
    const { tile } = renderGrid();
    const dataTransfer = makeDataTransfer();

    fireEvent.dragStart(tile('FRONT'), { dataTransfer });

    expect(dataTransfer.getData(SLOT_DRAG_MIME)).toBe('FRONT');
  });

  it('still uploads a genuine external file drop', () => {
    const { onSlotDrop, onDropFiles, tile } = renderGrid();
    const file = imageFile();

    fireEvent.drop(tile('LEFT_SIDE'), { dataTransfer: makeDataTransfer([file]) });

    expect(onDropFiles).toHaveBeenCalledWith('LEFT_SIDE', [file]);
    expect(onSlotDrop).not.toHaveBeenCalled();
  });

  it('ignores a drop onto the slot the drag started from', () => {
    const { onSlotDrop, onDropFiles, tile } = renderGrid();
    const dataTransfer = makeDataTransfer([imageFile()]);

    fireEvent.dragStart(tile('FRONT'), { dataTransfer });
    fireEvent.drop(tile('FRONT'), { dataTransfer });

    expect(onSlotDrop).not.toHaveBeenCalled();
    expect(onDropFiles).not.toHaveBeenCalled();
  });

  it('does not reorder after the drag is abandoned', () => {
    const { onSlotDrop, onDropFiles, tile } = renderGrid();

    fireEvent.dragStart(tile('FRONT'), { dataTransfer: makeDataTransfer() });
    fireEvent.dragEnd(tile('FRONT'));

    const file = imageFile();
    fireEvent.drop(tile('BACK'), { dataTransfer: makeDataTransfer([file]) });

    expect(onSlotDrop).not.toHaveBeenCalled();
    expect(onDropFiles).toHaveBeenCalledWith('BACK', [file]);
  });

  it('does not route drops at all while disabled', () => {
    const { onSlotDrop, onDropFiles, tile } = renderGrid({ disabled: true });
    const dataTransfer = makeDataTransfer([imageFile()]);

    fireEvent.dragStart(tile('FRONT'), { dataTransfer });
    fireEvent.drop(tile('BACK'), { dataTransfer });

    expect(onSlotDrop).not.toHaveBeenCalled();
    expect(onDropFiles).not.toHaveBeenCalled();
  });
});

describe('neutral viewed media selection',()=>{
  it.each(['light','dark'] as const)('changes only selected styling when preview changes (%s)',theme=>{
    const previous=document.documentElement.className;
    document.documentElement.classList.toggle('dark',theme==='dark');
    const onSelect=vi.fn(),onDelete=vi.fn(),onSetCover=vi.fn(),onPickForSlot=vi.fn(),onSlotDrop=vi.fn(),onDropFiles=vi.fn();
    const props={mediaBySlot,onSelect,onDelete,onSetCover,onPickForSlot,onSlotDrop,onDropFiles,missingRequiredSlots:['LEFT_SIDE'] as MediaViewSlot[]};
    try{
      const {container,rerender}=render(<MediaSlotGrid {...props} selectedId="front-1"/>);
      const slot=(name:string)=>container.querySelector(`[data-slot="${name}"]`)!;
      const assertSelected=(name:string)=>{
        expect(slot(name)).toHaveClass('border-[color:var(--text-primary)]','ring-2','ring-[color:var(--border-default)]');
        expect(slot(name)).not.toHaveClass('border-purple-600','ring-purple-600/30');
      };
      assertSelected('FRONT');
      expect(slot('BACK')).toHaveClass('border-gray-200');
      expect(slot('LEFT_SIDE')).toHaveClass('border-dashed','border-purple-500/40');
      fireEvent.click(slot('BACK').querySelector('.relative.h-full.w-full')!);
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(mediaBySlot.get('BACK'),'BACK');
      rerender(<MediaSlotGrid {...props} selectedId="back-1"/>);
      assertSelected('BACK');expect(slot('FRONT')).toHaveClass('border-gray-200');
      rerender(<MediaSlotGrid {...props} selectedId="front-1" disabled/>);
      assertSelected('FRONT');expect(slot('FRONT')).toHaveClass('opacity-60','cursor-not-allowed');
      for(const handler of [onDelete,onSetCover,onPickForSlot,onSlotDrop,onDropFiles])expect(handler).not.toHaveBeenCalled();
    }finally{document.documentElement.className=previous;}
  });
});
