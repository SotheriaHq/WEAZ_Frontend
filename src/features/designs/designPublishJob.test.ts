import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { persistExistingDesignEdit } from './designPublishJob';

const api = vi.hoisted(() => ({
  initializeDesignMediaUploads: vi.fn(), finalizeDesignUploads: vi.fn(), updateDesign: vi.fn(),
}));
vi.mock('@/api/DesignApi', () => ({
  ...api, DesignApi: { updateDesign: api.updateDesign }, initializeDesignUploads: vi.fn(), resolveDesignId: vi.fn(),
}));

class MockUpload {
  static status = 200;
  upload = { onprogress: undefined };
  onload?: () => void;
  status = 200;
  open() {}
  setRequestHeader() {}
  send() { this.status = MockUpload.status; queueMicrotask(() => this.onload?.()); }
}
const baseMediaIds = ['front','back','left','right'];
const input = {
  existingDesignId: 'design', title:'Obsidian', tags:['couture'],
  files: [{ file: new File(['new-detail'], 'detail.pre.jpg', {type:'image/jpeg'}), viewSlot:'DETAIL' }],
  coverIndex: 0, designMetadata: {},
  mediaPlan: { baseMediaIds, items: [...baseMediaIds.map((mediaId, index) => ({ mediaId, viewSlot:['FRONT','BACK','LEFT_SIDE','RIGHT_SIDE'][index] })), { localIndex:0, viewSlot:'DETAIL' }] },
};
describe('saved design edit media transaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockUpload.status = 200;
    vi.stubGlobal('XMLHttpRequest', MockUpload);
    api.initializeDesignMediaUploads.mockResolvedValue({ uploads: [{ fileId:'new-presign', expectedKey:'new-key', uploadUrl:'https://example.test/upload', method:'PUT' }] });
    api.finalizeDesignUploads.mockResolvedValue({ status:'IN_REVIEW' });
    api.updateDesign.mockResolvedValue({});
  });
  afterEach(() => vi.unstubAllGlobals());
  it.each(['publish','draft'] as const)('uploads the fifth image and submits the entire manifest for %s', async (action) => {
    await persistExistingDesignEdit(input, action);
    expect(api.initializeDesignMediaUploads).toHaveBeenCalledWith('design', [expect.objectContaining({ viewSlot:'DETAIL' })], true);
    expect(api.finalizeDesignUploads).toHaveBeenCalledWith('design', [expect.objectContaining({ fileId:'new-presign', s3Key:'new-key', viewSlot:'DETAIL' })], action === 'publish', expect.objectContaining({
      mediaManifest: { baseMediaIds, items: [...input.mediaPlan.items.slice(0,4), { uploadId:'new-presign', viewSlot:'DETAIL' }] },
      coverIndex: 0,
    }));
  });
  it('keeps original media untouched and does not request review if upload failed', async () => {
    MockUpload.status = 503;
    await expect(persistExistingDesignEdit(input, 'publish')).rejects.toThrow('503');
    expect(api.updateDesign).not.toHaveBeenCalled();
    expect(api.finalizeDesignUploads).not.toHaveBeenCalled();
  });
  it('fails closed with incomplete upload instructions', async () => {
    api.initializeDesignMediaUploads.mockResolvedValue({ uploads:[] });
    await expect(persistExistingDesignEdit(input, 'publish')).rejects.toThrow('Incomplete');
    expect(api.finalizeDesignUploads).not.toHaveBeenCalled();
  });
});
