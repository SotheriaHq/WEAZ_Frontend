import { deleteProductRestart, productRestartGeneration, putProductRestart, readProductRestart } from './productRestartStore';
import { productApi, type ProductCreateDto } from '@/api/ProductApi';
import {
  customOrderConfigurationsApi,
  type CustomOrderConfigurationUpsertInput,
} from '@/api/CustomOrderApi';
import { updateStorePolicies } from '@/api/StoreApi';
import { addClientDiagnostic } from '@/utils/clientDiagnostics';
import { emitProductStudioSync } from '@/utils/productStudioEvents';
import { updatePublishTask, removePublishTask } from '@/utils/publishTracker';
import {
  toBackendMediaViewSlot,
  type MediaViewSlot,
} from '@/utils/contentIntegrity';

export type ProductPublishUpload = {
  file: File;
  isPrimary: boolean;
  viewSlot: MediaViewSlot;
};

export type ProductPublishJobInput = {
  taskId: string;
  ownerId?: string;
  title: string;
  payload: ProductCreateDto;
  finalStatus: ProductCreateDto['status'];
  pendingUploads: ProductPublishUpload[];
  existingProductId?: string | null;
  completedUploadIds?: string[];
  customOrderBasisId?: string | null;
  customOrderConfigured?: boolean;
  pendingCustomOrderDraft?: Omit<
    CustomOrderConfigurationUpsertInput,
    'sourceId'
  > | null;
  shippingRegionsToPersist?: string[] | null;
  acknowledgeContentPolicy?: boolean;
  publishTaskScope?: { ownerId?: string };
  onComplete?: (result: { productId: string; payload: unknown }) => void;
  onError?: (error: Error, productId?: string) => void;
};

const activeJobs = new Set<string>();
const retryableInputs = new Map<string, { generation: number; input: ProductPublishJobInput }>();

export function isProductPublishJobRunning(taskId: string): boolean {
  return activeJobs.has(taskId);
}
export function getRetryableProductPublishJob(
  taskId: string,
): ProductPublishJobInput | undefined {
  const entry = retryableInputs.get(taskId);
  return entry?.generation === productRestartGeneration() ? entry.input : undefined;
}
export function clearRetryableProductPublishJob(taskId: string, ownerId?: string): void {
  retryableInputs.delete(taskId);
  if (ownerId) void deleteProductRestart(ownerId, taskId);
}

export async function resumeInterruptedProductLaunch(
  taskId: string,
  productId: string,
  scope: { ownerId?: string },
): Promise<string | null> {
  if (activeJobs.has(taskId)) return null;
  activeJobs.add(taskId);
  try {
    updatePublishTask(
      taskId,
      { status: 'finalizing', progress: 92, message: 'Publishing…', error: undefined },
      scope,
    );
    await productApi.submitProductForReview(productId);
    updatePublishTask(
      taskId,
      { status: 'published', progress: 100, message: 'In review' },
      scope,
    );
    emitProductStudioSync({ productId, reason: 'product-created' });
    window.setTimeout(() => removePublishTask(taskId, scope), 30_000);
    return null;
  } catch (error) {
    const response = (error as { response?: { data?: { message?: string | string[] } } })
      ?.response?.data?.message;
    const reason =
      (Array.isArray(response) ? response[0] : response) ||
      (error instanceof Error ? error.message : 'Failed to submit product');
    updatePublishTask(
      taskId,
      { status: 'failed', progress: 100, message: `Launch didn't finish — ${reason}`, error: reason },
      scope,
    );
    return reason;
  } finally {
    activeJobs.delete(taskId);
  }
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

const responseCode = (error: unknown) =>
  (error as { response?: { data?: { code?: string } } })?.response?.data?.code;

const failureReason = (error: unknown) => {
  const message = (error as { response?: { data?: { message?: string | string[] } } })
    ?.response?.data?.message;
  const first = Array.isArray(message) ? message[0] : message;
  if (typeof first === 'string' && first.trim()) return first.trim();
  return error instanceof Error ? error.message : 'Failed to create product';
};

async function resolveDraftWithBasis(
  draft: Omit<CustomOrderConfigurationUpsertInput, 'sourceId'>,
  productTitle: string,
  existingBasisId?: string | null,
): Promise<Omit<CustomOrderConfigurationUpsertInput, 'sourceId'>> {
  const basisId = String(draft.fabricRuleBasisId ?? existingBasisId ?? '').trim();
  if (basisId) return { ...draft, fabricRuleBasisId: basisId };
  const hiddenBasis = await customOrderConfigurationsApi.createFabricRuleBasis({
    label: `${productTitle.trim() || 'Product'} fabric rules`,
    measurementKeys: draft.requiredMeasurementKeys,
  });
  return { ...draft, fabricRuleBasisId: hiddenBasis.id };
}

async function runProductPublishJobInternal(
  input: ProductPublishJobInput,
  durableRetry = false,
): Promise<void> {
  if (activeJobs.has(input.taskId)) {
    addClientDiagnostic('warn', 'product-publish-job', 'Job already running', {
      taskId: input.taskId,
    });
    return;
  }
  activeJobs.add(input.taskId);
  retryableInputs.delete(input.taskId);

  const scope = input.publishTaskScope ?? { ownerId: input.ownerId };
  const startedAt = Date.now();
  let productId: string | undefined;
  const uploadedMediaIds = [...(input.completedUploadIds ?? [])];
  let customOrderBasisId = input.customOrderBasisId ?? null;
  let customOrderConfigured = Boolean(input.customOrderConfigured);

  let lastWriteAt = 0;
  const setProgress = (
    progress: number,
    message: string,
    status: 'uploading' | 'finalizing' | 'published' | 'failed' = 'uploading',
  ) => {
    const next = clamp(progress);
    const now = Date.now();
    const terminal = status === 'published' || status === 'failed';
    if (!terminal && status !== 'finalizing' && next < 100 && now - lastWriteAt < 220) {
      return;
    }
    lastWriteAt = now;
    updatePublishTask(
      input.taskId,
      {
        status,
        progress: next,
        message,
        designId: productId,
        legacyCollectionId: productId,
        collectionId: productId,
      },
      scope,
    );
  };

  const token = productRestartGeneration();
  const ownerId = input.ownerId;
  let persistent = false;
  let createRequested = false;
  const checkpoint = async (blocked: boolean) => {
    if (token !== productRestartGeneration()) throw new Error('Product recovery session ended');
    if (!ownerId || !persistent) return;
    const { onComplete: _done, onError: _error, ...serializable } = input;
    await putProductRestart({ ownerId, taskId: input.taskId, blocked, value: {
      ...serializable, existingProductId: productId ?? input.existingProductId,
      completedUploadIds: [...uploadedMediaIds], customOrderBasisId, customOrderConfigured,
    } }, token);
  };

  const finalStatus = input.finalStatus ?? 'ACTIVE';
  const hasUploads = input.pendingUploads.length > 0;
  const createAsDraftForUploads = hasUploads && finalStatus === 'ACTIVE';

  try {
    if (ownerId && input.pendingUploads.length && typeof navigator !== 'undefined' && navigator.locks) {
      persistent = true;
      try { await checkpoint(false); }
      catch {
        if (durableRetry || token !== productRestartGeneration()) throw new Error('Product recovery unavailable');
        persistent = false;
      }
    }
    if (input.acknowledgeContentPolicy) {
      try {
        await productApi.acknowledgeContentPolicy();
      } catch (ackError) {
        addClientDiagnostic('warn', 'product-publish-job', 'Content policy ack failed', {
          error: ackError instanceof Error ? ackError.message : String(ackError),
        });
      }
    }
    if (input.shippingRegionsToPersist && input.shippingRegionsToPersist.length) {
      try {
        await updateStorePolicies({
          shippingRegions: input.shippingRegionsToPersist,
        });
      } catch (policyError) {
        addClientDiagnostic('warn', 'product-publish-job', 'Shipping policy persist failed', {
          error:
            policyError instanceof Error
              ? policyError.message
              : String(policyError),
        });
      }
    }

    let created: { id: string; stockVersion?: string };
    if (input.existingProductId) {
      created = { id: input.existingProductId };
      productId = input.existingProductId;
      setProgress(20, 'Uploading…');
    } else {
      setProgress(8, 'Creating…');
      await checkpoint(true);
      createRequested = true;
      created = await productApi.createProduct(
        createAsDraftForUploads
          ? { ...input.payload, status: 'DRAFT' }
          : input.payload,
      );
      if (!created?.id) throw new Error('Product creation could not be confirmed');
      productId = created.id;
      await checkpoint(false);
      setProgress(20, 'Uploading…');
    }

    for (let i = uploadedMediaIds.length; i < input.pendingUploads.length; i += 1) {
      const upload = input.pendingUploads[i];
      let result: { id: string };
      await checkpoint(true);
      try {
        result = await productApi.uploadProductMedia(
          created.id,
          upload.file,
          upload.isPrimary,
          upload.viewSlot,
        );
      } catch (uploadError) {
        addClientDiagnostic('warn', 'product-publish-job', 'Media upload retrying', {
          taskId: input.taskId,
          productId: created.id,
          fileIndex: i,
          error: uploadError instanceof Error ? uploadError.message : 'unknown',
        });
        result = await productApi.uploadProductMedia(
          created.id,
          upload.file,
          upload.isPrimary,
          upload.viewSlot,
        );
      }
      uploadedMediaIds.push(result.id);
      await checkpoint(false);
      setProgress(
        20 + Math.round(((i + 1) / input.pendingUploads.length) * 60),
        'Uploading…',
      );
    }

    if (input.pendingCustomOrderDraft && !customOrderConfigured) {
      setProgress(84, 'Setting up…', 'finalizing');
      await checkpoint(true);
      const draftWithBasis = await resolveDraftWithBasis(
        input.pendingCustomOrderDraft,
        input.title,
        customOrderBasisId,
      );
      customOrderBasisId = draftWithBasis.fabricRuleBasisId ?? null;
      try {
        await customOrderConfigurationsApi.create({
          ...draftWithBasis,
          sourceId: created.id,
        });
      } catch (configurationError) {
        if (responseCode(configurationError) !== 'CUSTOM_ORDER_CONFIGURATION_EXISTS') {
          throw configurationError;
        }
      }
      customOrderConfigured = true;
      await checkpoint(false);
    }

    if (createAsDraftForUploads) {
      setProgress(92, 'Publishing…', 'finalizing');
      const media = uploadedMediaIds.map((fileUploadId, index) => ({
        fileUploadId,
        viewSlot: toBackendMediaViewSlot(
          input.pendingUploads[index]?.viewSlot,
          index,
        ),
        orderIndex: index,
      }));
      const expectedStockVersion =
        created.stockVersion ??
        (await productApi.getProduct(created.id))?.stockVersion;
      await checkpoint(true);
      await productApi.updateProduct(created.id, {
        ...input.payload,
        status: finalStatus,
        media,
        ...(expectedStockVersion ? { expectedStockVersion } : {}),
      } as Partial<ProductCreateDto>);
    }

    if (ownerId && persistent) await deleteProductRestart(ownerId, input.taskId);
    if (token !== productRestartGeneration()) return;
    setProgress(100, finalStatus === 'DRAFT' ? 'Draft saved' : 'In review', 'published');
    emitProductStudioSync({ productId: created.id, reason: 'product-created' });
    input.onComplete?.({ productId: created.id, payload: created });
    addClientDiagnostic('info', 'product-publish-job', 'Publish job completed', {
      taskId: input.taskId,
      productId,
      durationMs: Date.now() - startedAt,
      fileCount: input.pendingUploads.length,
    });
    window.setTimeout(() => removePublishTask(input.taskId, scope), 30_000);
  } catch (error) {
    if (token !== productRestartGeneration()) return;
    const err = new Error(failureReason(error));
    addClientDiagnostic('error', 'product-publish-job', 'Publish job failed', {
      taskId: input.taskId,
      productId,
      durationMs: Date.now() - startedAt,
      error: err.message,
    });
    if (productId || !createRequested) retryableInputs.set(input.taskId, { generation: token, input: { ...input,
      existingProductId: productId ?? input.existingProductId,
      completedUploadIds: [...uploadedMediaIds],
      customOrderBasisId,
      customOrderConfigured,
    } });
    updatePublishTask(
      input.taskId,
      {
        status: 'failed',
        progress: 100,
        designId: productId,
        legacyCollectionId: productId,
        collectionId: productId,
        message: productId
          ? `Upload didn't finish — ${err.message}`
          : `Create failed — ${err.message}`,
        error: err.message,
      },
      scope,
    );
    input.onError?.(err, productId);
  } finally {
    activeJobs.delete(input.taskId);
  }
}

export async function runProductPublishJob(input: ProductPublishJobInput): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.locks || !input.ownerId) return runProductPublishJobInternal(input);
  await navigator.locks.request(`aru-product-job:${input.ownerId}:${input.taskId}`, { ifAvailable: true }, async (lock) => {
    if (lock) await runProductPublishJobInternal(input);
  });
}

export async function resumeSavedProductUpload(taskId: string, ownerId?: string): Promise<boolean> {
  if (!ownerId || typeof navigator === 'undefined' || !navigator.locks) return false;
  const token = productRestartGeneration();
  return navigator.locks.request(`aru-product-job:${ownerId}:${taskId}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return true;
    const saved = await readProductRestart(ownerId, taskId);
    const input = saved?.value as ProductPublishJobInput | undefined;
    if (token !== productRestartGeneration() || !saved || saved.blocked || !input ||
        input.ownerId !== ownerId || input.taskId !== taskId) return false;
    await runProductPublishJobInternal(input, true);
    return true;
  });
}
