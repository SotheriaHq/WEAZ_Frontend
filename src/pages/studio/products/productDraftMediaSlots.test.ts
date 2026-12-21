import { describe, expect, it } from 'vitest';
import editor from './EditProduct.tsx?raw';
import productApi from '@/api/ProductApi.ts?raw';
import { buildDraftMediaSlotPayload } from './mediaUtils';

describe('saved product draft image roles', () => {
  it('saves and reopens exact swapped identities, preserving all four images and the selected cover', () => {
    const original = [
      { id: 'front-row', fileUploadId: 'front-file', viewSlot: 'FRONT' },
      { id: 'back-row', fileUploadId: 'cover-file', viewSlot: 'BACK', isPrimary: true },
      { id: 'left-row', fileUploadId: 'left-file', viewSlot: 'LEFT_SIDE' },
      { id: 'right-row', fileUploadId: 'right-file', viewSlot: 'RIGHT_SIDE' },
    ];
    const changed = original.map((file) => ({
      ...file,
      viewSlot: file.id === 'left-row' ? 'RIGHT_SIDE' : file.id === 'right-row' ? 'LEFT_SIDE' : file.viewSlot,
    }));
    const serverRows = buildDraftMediaSlotPayload(changed);
    const reopened = Object.fromEntries(serverRows.map(({ viewSlot, fileUploadId }) => [viewSlot, fileUploadId]));
    expect(reopened).toEqual({ FRONT: 'front-file', BACK: 'cover-file', LEFT_SIDE: 'right-file', RIGHT_SIDE: 'left-file' });
    expect(serverRows[0]).toMatchObject({ fileUploadId: 'cover-file', viewSlot: 'BACK', orderIndex: 0 });
    expect(serverRows).toHaveLength(4);
  });

  it('does not submit an incomplete replacement while one image is uploading', () => {
    expect(() => buildDraftMediaSlotPayload([
      { id: 'front', fileUploadId: 'front-file', viewSlot: 'FRONT' },
      { id: 'pending-left', viewSlot: 'LEFT_SIDE' },
    ])).toThrow('Finish uploading');
  });

  it('forwards structured roles from both draft save paths only after a role edit', () => {
    expect(editor).toContain('if (productId) draftMediaSlotEditRef.current = { productId };');
    expect(editor.match(/draftMediaSlotEdit \? buildDraftMediaSlotPayload\(mediaUrls\) : undefined/g)).toHaveLength(2);
    expect(editor.match(/structuredMediaPayload && structuredMediaPayload.length > 0/g)).toHaveLength(2);
    expect(productApi).toMatch(/payload\.media\s*=/);
  });
});
