import {
  DesignApi,
  finalizeDesignUploads,
  initializeDesignUploads,
  initializeDesignMediaUploads,
  resolveDesignId,
  type CompletionDto,
  type DesignMetadata,
  type PresignEntry,
} from '@/api/DesignApi';
import { customOrderConfigurationsApi } from '@/api/CustomOrderApi';
import { addClientDiagnostic } from '@/utils/clientDiagnostics';
import { normalizeMediaViewSlot } from '@/utils/contentIntegrity';
import { preprocessImageFile } from '@/utils/imagePreprocess';
import {
  sniffImageFormat,
  isBrowserDisplayableSniff,
  isUnreadableSniff,
} from '@/utils/imageByteSniff';
import { getNormalizedImageFile } from '@/api/UploadApi';
import { WEB_UPLOAD_POLICIES, assertValidUploadFiles } from '@/utils/uploadValidation';
import {
  updatePublishTask,
  removePublishTask,
  markPublishFailedDesignId,
  type PublishTaskKind,
} from '@/utils/publishTracker';
import type { DesignEditMediaPlan } from './designEditMediaPlan';
import { removeDesignPublishRecovery } from './designPublishRecovery';

export type DesignPublishJobInput = {
  taskId: string;
  ownerId?: string;
  title: string;
  description?: string;
  minPrice?: number;
  maxPrice?: number;
  tags: string[];
  files: Array<{
    file: File;
    viewSlot?: string | null;
  }>;
  coverIndex: number;
  designMetadata: DesignMetadata;
  existingDesignId?: string;
  mediaPlan?: DesignEditMediaPlan;
  pendingCustomOrderDraft?: Record<string, unknown> | null;
  measurementGender?: 'MEN' | 'WOMEN' | 'UNISEX' | string;
  publishTaskScope?: { ownerId?: string };
  kind?: PublishTaskKind;
  onComplete?: (result: {
    designId: string;
    payload: unknown;
  }) => void;
  onError?: (error: Error, designId?: string) => void;
};

const MAX_RETRY_ATTEMPTS = 2;
const RETRY_DELAY_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const clamp = (n: number) => Math.max(0, Math.min(100, n));

const isImageUploadFile = (file: File) =>
  file.type.trim().toLowerCase().startsWith('image/') ||
  /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name);

const isAlreadyUploadReady = (file: File, maxSizeBytes: number) => {
  if (!isImageUploadFile(file)) {
    return file.size <= maxSizeBytes;
  }
  const type = file.type.trim().toLowerCase();
  if (file.size <= maxSizeBytes && /image\/gif/i.test(type)) {
    return true;
  }
  if (file.size <= maxSizeBytes && /\.pre\.(jpe?g|png|webp)$/i.test(file.name)) {
    return true;
  }
  return false;
};

async function prepareFiles(
  files: DesignPublishJobInput['files'],
): Promise<Array<{ file: File; viewSlot: ReturnType<typeof normalizeMediaViewSlot> }>> {
  const maxSizeBytes = WEB_UPLOAD_POLICIES.designMedia.maxSizeBytes;
  const prepared = await Promise.all(
    files.map(async (item, index) => {
      const viewSlot = normalizeMediaViewSlot(item.viewSlot, index);
      const file = item.file;

      if (isAlreadyUploadReady(file, maxSizeBytes)) {
        return { file, viewSlot };
      }

      if (!isImageUploadFile(file)) {
        return { file, viewSlot };
      }

      let localFailureReason: 'preprocess-failed' | 'still-over-limit' | null = null;
      try {
        const processed = await preprocessImageFile(file, {
          maxSizeBytes,
          preferredSizeBytes: WEB_UPLOAD_POLICIES.designMedia.preferredSizeBytes,
        });
        if (processed.file.size <= maxSizeBytes) {
          return { file: processed.file, viewSlot };
        }
        localFailureReason = 'still-over-limit';
      } catch {
        localFailureReason = 'preprocess-failed';
      }

      const sniffed = await sniffImageFormat(file);
      if (
        !isUnreadableSniff(sniffed) &&
        (file.size > maxSizeBytes ||
          localFailureReason === 'still-over-limit' ||
          !isBrowserDisplayableSniff(sniffed))
      ) {
        try {
          const transcoded = await getNormalizedImageFile(file);
          if (transcoded.size <= maxSizeBytes) {
            return { file: transcoded, viewSlot };
          }
        } catch {
          /* keep original; assertValidUploadFiles will reject if oversize */
        }
      }

      return { file, viewSlot };
    }),
  );

  assertValidUploadFiles(
    prepared.map((p) => p.file),
    WEB_UPLOAD_POLICIES.designMedia,
  );
  return prepared;
}

function uploadPresigned(
  entry: PresignEntry,
  file: File,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!entry.uploadUrl) {
      reject(new Error(`Missing upload URL for ${file.name}`));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onerror = () => reject(new Error('File upload failed'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`File upload failed with status ${xhr.status}`));
    };
    const method = entry.method;
    if (method !== 'PUT') { reject(new Error('Upload configuration is invalid. Please retry.')); return; }
    try {
      xhr.open(method, entry.uploadUrl, true);
    } catch {
      reject(new Error('Upload URL is invalid. Please retry.'));
      return;
    }
    Object.entries(entry.uploadHeaders ?? { 'Content-Type': file.type || 'application/octet-stream' }).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    xhr.send(file);
  });
}

export async function persistExistingDesignEdit(input: Pick<DesignPublishJobInput, 'title' | 'description' | 'minPrice' | 'maxPrice' | 'tags' | 'files' | 'coverIndex' | 'designMetadata' | 'mediaPlan'> & { existingDesignId: string }, action: 'draft' | 'publish', onProgress: (n: number, message: string) => void = () => undefined) {
  const { existingDesignId: designId, mediaPlan } = input;
  const prepared = await prepareFiles(input.files);
  if (prepared.length && !mediaPlan) throw new Error('Media changes cannot be restored safely. Open the editor again.');
  const completions: CompletionDto[] = [];
  let manifest: { baseMediaIds: string[]; items: Array<{ mediaId?: string; uploadId?: string; viewSlot: string }> } | undefined;
  if (mediaPlan) {
    const allLocal = mediaPlan.items.flatMap(item => item.localIndex === undefined ? [] : [item.localIndex]);
    if (allLocal.length !== prepared.length || new Set(allLocal).size !== prepared.length || allLocal.some(index => index < 0 || index >= prepared.length)) throw new Error('Media upload plan changed.');
    const uploads = prepared.length
      ? (await initializeDesignMediaUploads(designId, prepared.map(({ file, viewSlot }) => ({ name: file.name, type: file.type, size: file.size, viewSlot })), true)).uploads
      : [];
    if (uploads.length !== prepared.length || new Set(uploads.map(entry => entry.fileId)).size !== uploads.length) throw new Error('Incomplete upload instructions; no design media changed.');
    await Promise.all(uploads.map(async (entry, index) => {
      const item = prepared[index];
      let attempt = 0;
      while (true) {
        try {
          await uploadPresigned(entry, item.file, () => undefined);
          break;
        } catch (error) {
          if (++attempt > MAX_RETRY_ATTEMPTS) throw error;
          await sleep(RETRY_DELAY_MS * attempt);
        }
      }
      completions.push({ fileId: entry.fileId, s3Key: entry.expectedKey, actualSize: item.file.size, actualMimeType: item.file.type, viewSlot: item.viewSlot });
      onProgress(35 + Math.round(completions.length / uploads.length * 40), 'Uploading media…');
    }));
    manifest = { baseMediaIds: mediaPlan.baseMediaIds, items: mediaPlan.items.map(item => item.mediaId
      ? { mediaId: item.mediaId, viewSlot: item.viewSlot }
      : { uploadId: uploads[item.localIndex!].fileId, viewSlot: item.viewSlot }) };
  }
  await DesignApi.updateDesign(designId, { ...input.designMetadata, title: input.title, description: input.description, minPrice: input.minPrice, maxPrice: input.maxPrice, tags: input.tags });
  onProgress(90, 'Finishing…');
  return finalizeDesignUploads(designId, completions, action === 'publish', {
    action,
    designMetadata: input.designMetadata,
    mediaManifest: manifest,
    ...(manifest && manifest.items.length ? { coverIndex: input.coverIndex } : {}),
  });
}

const activeJobs = new Map<string, AbortController>();

export function isDesignPublishJobRunning(taskId: string) {
  return activeJobs.has(taskId);
}

export async function runDesignPublishJob(input: DesignPublishJobInput): Promise<void> {
  if (activeJobs.has(input.taskId)) {
    addClientDiagnostic('warn', 'design-publish-job', 'Job already running', {
      taskId: input.taskId,
    });
    return;
  }

  const controller = new AbortController();
  activeJobs.set(input.taskId, controller);
  const scope = input.publishTaskScope ?? { ownerId: input.ownerId };
  const startedAt = Date.now();
  let designId: string | undefined = input.existingDesignId;
  let stage: 'initialize' | 'upload' | 'finalize' = 'initialize';

  let lastProgressWriteAt = 0;
  let lastWrittenProgress = -1;
  const setProgress = (
    progress: number,
    message: string,
    status: 'uploading' | 'finalizing' | 'published' | 'failed' = 'uploading',
  ) => {
    const next = clamp(progress);
    const now = Date.now();
    const isTerminal = status === 'published' || status === 'failed';
    const isMilestone =
      status === 'finalizing' ||
      next === 0 ||
      next >= 100 ||
      Math.abs(next - lastWrittenProgress) >= 3 ||
      now - lastProgressWriteAt >= 280;
    if (!isTerminal && !isMilestone) return;
    lastProgressWriteAt = now;
    lastWrittenProgress = next;
    updatePublishTask(
      input.taskId,
      {
        status,
        progress: next,
        message,
        designId,
        legacyCollectionId: designId,
        collectionId: designId,
      },
      scope,
    );
  };

  try {
    try {
      await DesignApi.acknowledgeContentPolicy();
    } catch (ackError) {
      addClientDiagnostic('warn', 'design-publish-job', 'Content policy ack failed', {
        error: ackError instanceof Error ? ackError.message : String(ackError),
      });
    }

    setProgress(5, 'Preparing…');

    if (input.existingDesignId) {
      designId = input.existingDesignId;
      stage = 'upload';
      const finalized = await persistExistingDesignEdit({ ...input, existingDesignId: designId }, 'publish', setProgress);
      setProgress(100, 'In review', 'published');
      void removeDesignPublishRecovery(input.taskId);
      input.onComplete?.({ designId, payload: finalized });
      window.setTimeout(() => removePublishTask(input.taskId, scope), 30_000);
      return;
    }

    const prepared = await prepareFiles(input.files);
    setProgress(12, 'Starting…');

    const initResp = await initializeDesignUploads({
      title: input.title,
      description: input.description,
      minPrice: input.minPrice,
      maxPrice: input.maxPrice,
      tags: input.tags,
      files: prepared.map(({ file, viewSlot }) => ({
        name: file.name,
        type: file.type,
        size: file.size,
        viewSlot,
      })),
      draftOnly: Boolean(input.pendingCustomOrderDraft),
      ...input.designMetadata,
    });

    designId = resolveDesignId(initResp);
    if (!designId) {
      throw new Error('Server did not return a design id');
    }
    stage = 'upload';
    setProgress(20, 'Uploading…');

    const uploads = Array.isArray(initResp.uploads) ? initResp.uploads : [];
    if (uploads.length !== prepared.length) {
      throw new Error('Server did not return upload instructions');
    }

    const perFile: Record<string, number> = Object.fromEntries(
      uploads.map((u) => [u.fileId, 0]),
    );
    const reportAggregate = () => {
      const values = Object.values(perFile);
      const avg =
        values.length === 0
          ? 0
          : values.reduce((a, b) => a + b, 0) / values.length;
      setProgress(20 + Math.round(avg * 0.68), 'Uploading…');
    };

    const completions: CompletionDto[] = [];
    await Promise.all(
      uploads.map(async (entry, index) => {
        const file = prepared[index]?.file;
        if (!file) throw new Error('Missing file for presign entry');
        let attempt = 0;
        while (attempt <= MAX_RETRY_ATTEMPTS) {
          try {
            await uploadPresigned(entry, file, (pct) => {
              perFile[entry.fileId] = pct;
              reportAggregate();
            });
            completions.push({
              fileId: entry.fileId,
              s3Key: entry.expectedKey,
              actualSize: file.size,
              actualMimeType: file.type,
              viewSlot: entry.viewSlot ?? prepared[index]?.viewSlot,
            });
            perFile[entry.fileId] = 100;
            reportAggregate();
            break;
          } catch (err) {
            attempt += 1;
            if (attempt > MAX_RETRY_ATTEMPTS) throw err;
            await sleep(RETRY_DELAY_MS * attempt);
          }
        }
      }),
    );

    stage = 'finalize';
    if (input.pendingCustomOrderDraft) {
      setProgress(90, 'Setup…', 'finalizing');
      await finalizeDesignUploads(designId, completions, false, {
        action: 'draft',
        coverIndex: input.coverIndex,
        designMetadata: input.designMetadata,
      });
      const draft = input.pendingCustomOrderDraft as any;
      await customOrderConfigurationsApi.create({
        ...draft,
        fabricRuleBasisId:
          String(draft.fabricRuleBasisId ?? '').trim() ||
          (
            await customOrderConfigurationsApi.createFabricRuleBasis({
              label: `${input.title.trim() || 'Custom order'} fabric rules`,
              measurementKeys: draft.requiredMeasurementKeys,
              gender: (['MEN', 'WOMEN', 'UNISEX'].includes(
                String(input.measurementGender ?? '').toUpperCase(),
              )
                ? String(input.measurementGender).toUpperCase()
                : 'UNISEX') as 'MEN' | 'WOMEN' | 'UNISEX',
            })
          ).id,
        sourceId: designId,
      }).catch((configurationError: unknown) => {
        const code = (configurationError as { response?: { data?: { code?: string } } })
          ?.response?.data?.code;
        if (code !== 'CUSTOM_ORDER_CONFIGURATION_EXISTS') throw configurationError;
      });
      setProgress(96, 'Finishing…', 'finalizing');
      const finalized = await finalizeDesignUploads(designId, [], true, {
        action: 'publish',
        coverIndex: input.coverIndex,
        designMetadata: input.designMetadata,
      });
      setProgress(100, 'In review', 'published');
      void removeDesignPublishRecovery(input.taskId);
      input.onComplete?.({ designId, payload: finalized });
    } else {
      setProgress(92, 'Finishing…', 'finalizing');
      const finalized = await finalizeDesignUploads(designId, completions, true, {
        action: 'publish',
        coverIndex: input.coverIndex,
        designMetadata: input.designMetadata,
      });
      setProgress(100, 'In review', 'published');
      void removeDesignPublishRecovery(input.taskId);
      input.onComplete?.({ designId, payload: finalized });
    }

    addClientDiagnostic('info', 'design-publish-job', 'Publish job completed', {
      taskId: input.taskId,
      designId,
      durationMs: Date.now() - startedAt,
      fileCount: input.files.length,
    });
    window.setTimeout(() => removePublishTask(input.taskId, scope), 30_000);
  } catch (error) {
    const err =
      error instanceof Error ? error : new Error('Failed to go live with design');
    addClientDiagnostic('error', 'design-publish-job', 'Publish job failed', {
      taskId: input.taskId,
      designId,
      stage,
      durationMs: Date.now() - startedAt,
      error: err.message,
    });
    const isFreshDraftFailure = Boolean(designId) && !input.existingDesignId;
    updatePublishTask(
      input.taskId,
      {
        status: 'failed',
        progress: 100,
        designId,
        legacyCollectionId: designId,
        collectionId: designId,
        ...(isFreshDraftFailure ? { kind: 'draft' as PublishTaskKind } : {}),
        message: designId
          ? "Publish didn't finish — open the draft to try again"
          : 'Go live failed',
        error: err.message,
      },
      scope,
    );
    if (isFreshDraftFailure && designId) {
      markPublishFailedDesignId(designId, {
        ownerId: scope.ownerId,
        title: input.title,
      });
      void DesignApi.reportDesignPublishFailure(designId, {
        title: input.title,
        reason: err.message,
        stage,
      }).catch((reportError) => {
        addClientDiagnostic(
          'warn',
          'design-publish-job',
          'Publish-failure report could not be sent',
          {
            taskId: input.taskId,
            designId,
            error:
              reportError instanceof Error
                ? reportError.message
                : String(reportError),
          },
        );
      });
    }
    input.onError?.(err, designId);
  } finally {
    activeJobs.delete(input.taskId);
  }
}

export function unlockDocumentScroll() {
  if (typeof document === 'undefined') return;
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  document.body.style.pointerEvents = '';
  document.documentElement.style.pointerEvents = '';
}
