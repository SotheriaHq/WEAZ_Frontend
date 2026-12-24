import { describe, expect, it } from 'vitest';
import { buildDesignEditMediaPlan } from './designEditMediaPlan';
import type { MediaItem } from '@/types/media';

describe('Design edit media manifest', () => {
  const originals: MediaItem[] = ['FRONT','BACK','LEFT_SIDE','RIGHT_SIDE'].map((viewSlot, index) => ({
    id: String(index), remoteId: String(index), viewSlot, previewUrl: '', kind: 'image',
  }));
  const base = originals.map(x => x.remoteId!);
  const extra: MediaItem = { id: 'new', file: new File(['image'],'detail.jpg',{type:'image/jpeg'}), kind:'image', previewUrl:'blob:detail', viewSlot:'DETAIL' };
  it('sends four saved references plus one real upload, not merely new file count', () => {
    expect(buildDesignEditMediaPlan([...originals, extra], base)).toEqual({
      baseMediaIds: base, items: [...originals.map(x => ({ mediaId: x.remoteId, viewSlot: x.viewSlot })), { localIndex: 0, viewSlot: 'DETAIL' }],
    });
  });
  it('replaces/reorders by identity and protects unrelated originals', () => {
    const next = [{ ...extra, viewSlot: 'FRONT' }, originals[1], originals[3], originals[2]];
    const plan = buildDesignEditMediaPlan(next, base);
    expect(plan.baseMediaIds).toEqual(base);
    expect(plan.items.map(item => item.mediaId ?? item.localIndex)).toEqual([0, '1', '3', '2']);
  });
  it('rejects missing source instead of silently dropping it', () => {
    expect(() => buildDesignEditMediaPlan([{ ...extra, file: undefined }], base)).toThrow();
  });
});
