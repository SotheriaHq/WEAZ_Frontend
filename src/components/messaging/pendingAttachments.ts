import { messagingApi, type MessageAttachment } from '@/api/MessagingApi';
import { getApiSessionScope } from '@/api/httpClient';

export type PendingAttachment = {
  localId: string;
  fileName: string;
  previewUrl: string | null;
  file: File;
  fileId: string | null;
  sessionScope: ReturnType<typeof getApiSessionScope>;
  task: Promise<string> | null;
};

export function uploadPendingAttachment(entry: PendingAttachment): Promise<string> {
  if (entry.sessionScope !== getApiSessionScope()) return Promise.reject(new Error('Your session changed. Select the attachment again.'));
  if (entry.fileId) return Promise.resolve(entry.fileId);
  if (entry.task) return entry.task;
  entry.task = messagingApi.uploadMessageAttachment(entry.file).then((result) => {
    if (!result?.id) throw new Error('Attachment upload did not return a file ID');
    entry.fileId = result.id;
    return result.id;
  }).finally(() => { entry.task = null; });
  return entry.task;
}

export function previewAttachments(entries: PendingAttachment[]): MessageAttachment[] {
  return entries.map((entry) => ({
    id: entry.localId,
    kind: entry.file.type.startsWith('image/') ? 'IMAGE' : 'DOCUMENT',
    file: {
      id: entry.fileId ?? '',
      s3Url: entry.previewUrl ?? '',
      originalName: entry.fileName,
      mimeType: entry.file.type,
      size: entry.file.size,
    },
  }));
}

export function releaseAttachmentPreviews(entries: PendingAttachment[]) {
  entries.forEach((entry) => { if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl); });
}
