import { beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadPendingAttachment, previewAttachments, type PendingAttachment } from './pendingAttachments';

const mocks = vi.hoisted(() => ({ upload: vi.fn(), scope: 1 }));
vi.mock('@/api/MessagingApi', () => ({ messagingApi: { uploadMessageAttachment: mocks.upload } }));
vi.mock('@/api/httpClient', () => ({ getApiSessionScope: () => mocks.scope }));

const attachment = (): PendingAttachment => ({
  localId: 'local', fileName: 'photo.png', previewUrl: 'blob:photo',
  file: new File(['photo'], 'photo.png', { type: 'image/png' }),
  fileId: null, sessionScope: 1, task: null,
});

describe('pending message attachments', () => {
  beforeEach(() => { mocks.upload.mockReset(); mocks.scope = 1; });

  it('shares an in-flight upload between selection and Send', async () => {
    let finish!: (value: { id: string }) => void;
    mocks.upload.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const entry = attachment();
    const first = uploadPendingAttachment(entry);
    expect(uploadPendingAttachment(entry)).toBe(first);
    expect(previewAttachments([entry])[0].file.s3Url).toBe('blob:photo');
    finish({ id: 'uploaded' });
    expect(await first).toBe('uploaded');
    expect(await uploadPendingAttachment(entry)).toBe('uploaded');
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });

  it('retries only failed uploads and keeps successful IDs', async () => {
    mocks.upload.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ id: 'uploaded' });
    const entry = attachment();
    await expect(uploadPendingAttachment(entry)).rejects.toThrow('offline');
    expect(await uploadPendingAttachment(entry)).toBe('uploaded');
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });

  it('refuses to reuse an attachment after the session changes', async () => {
    const entry = attachment();
    mocks.scope = 2;
    await expect(uploadPendingAttachment(entry)).rejects.toThrow('session changed');
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
