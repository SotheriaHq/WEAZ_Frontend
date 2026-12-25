import { beforeEach, describe, expect, it, vi } from 'vitest';
import { productApi } from '@/api/ProductApi';
import { customOrderConfigurationsApi } from '@/api/CustomOrderApi';
import { createPublishTask, readPublishTasks } from '@/utils/publishTracker';
import { resumeInterruptedProductLaunch, runProductPublishJob, getRetryableProductPublishJob,
  clearRetryableProductPublishJob, resumeSavedProductUpload } from './productPublishJob';

import { readProductRestart } from './productRestartStore';

vi.mock('./productRestartStore', () => ({
  readProductRestart: vi.fn(),
  putProductRestart: vi.fn().mockResolvedValue(undefined),
  deleteProductRestart: vi.fn().mockResolvedValue(undefined),
  productRestartGeneration: () => 0,
}));

vi.mock('@/api/ProductApi', () => ({ productApi: { submitProductForReview: vi.fn(),
  createProduct: vi.fn(), uploadProductMedia: vi.fn(), updateProduct: vi.fn(), getProduct: vi.fn() } }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrderConfigurationsApi: {
  createFabricRuleBasis: vi.fn(), create: vi.fn() } }));
vi.mock('@/api/StoreApi', () => ({ updateStorePolicies: vi.fn() }));
vi.mock('@/utils/clientDiagnostics', () => ({ addClientDiagnostic: vi.fn() }));
vi.mock('@/utils/productStudioEvents', () => ({ emitProductStudioSync: vi.fn() }));

const scope = { ownerId: 'owner-1' };
const task = () => createPublishTask({ title: 'The Checks', ownerId: 'owner-1', entity: 'product' });
const stored = (id: string) => readPublishTasks(scope, 'product').find((entry) => entry.id === id);

describe('resumeInterruptedProductLaunch', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('sends a product cut off by a reload to the reviewers', async () => {
    vi.mocked(productApi.submitProductForReview).mockResolvedValue({} as never);
    const { id } = task();
    await expect(resumeInterruptedProductLaunch(id, 'product-1', scope)).resolves.toBeNull();
    expect(productApi.submitProductForReview).toHaveBeenCalledWith('product-1');
    expect(stored(id)?.status).toBe('published');
  });

  it("shows the server's reason instead of failing silently", async () => {
    vi.mocked(productApi.submitProductForReview).mockRejectedValue({
      response: { data: { message: 'Front, Back, Left, and Right media are required.' } },
    });
    const { id } = task();
    await expect(resumeInterruptedProductLaunch(id, 'product-1', scope)).resolves.toBe(
      'Front, Back, Left, and Right media are required.',
    );
    expect(stored(id)?.status).toBe('failed');
    expect(stored(id)?.message).toContain('media are required');
  });
});

describe('product draft save and interrupted media recovery', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  function draftInput() {
    const { id } = createPublishTask({ title: 'Draft', ownerId: 'owner-1', entity: 'product', kind: 'draft' });
    return { taskId: id, ownerId: 'owner-1', title: 'Draft', finalStatus: 'DRAFT' as const,
      payload: { title: 'Draft', status: 'DRAFT' } as Parameters<typeof runProductPublishJob>[0]['payload'],
      pendingUploads: [
        { file: new File(['front'], 'front.jpg', { type: 'image/jpeg' }), isPrimary: true, viewSlot: 'FRONT' as const },
        { file: new File(['back'], 'back.jpg', { type: 'image/jpeg' }), isPrimary: false, viewSlot: 'BACK' as const },
      ],
    };
  }

  it('saves incomplete drafts without submitting them for review', async () => {
    const input = draftInput();
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'draft-1' } as never);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValue({ id: 'file-1' } as never);
    await runProductPublishJob(input);
    expect(productApi.createProduct).toHaveBeenCalledExactlyOnceWith(input.payload);
    expect(productApi.updateProduct).not.toHaveBeenCalled();
    expect(productApi.submitProductForReview).not.toHaveBeenCalled();
    expect(stored(input.taskId)).toMatchObject({ status: 'saved', message: 'Draft saved', progress: 100 });
  });

  it('retains the draft, photos and upload checkpoint after failure and resumes without duplicates', async () => {
    const input = draftInput();
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'draft-1' } as never);
    vi.mocked(productApi.uploadProductMedia)
      .mockResolvedValueOnce({ id: 'front-id' } as never)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));
    await runProductPublishJob(input);
    expect(stored(input.taskId)?.status).toBe('failed');
    const retry = getRetryableProductPublishJob(input.taskId)!;
    expect(retry.existingProductId).toBe('draft-1');
    expect(retry.completedUploadIds).toEqual(['front-id']);
    expect(retry.pendingUploads[1].file).toBe(input.pendingUploads[1].file);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValue({ id: 'back-id' } as never);
    await runProductPublishJob(retry);
    expect(productApi.createProduct).toHaveBeenCalledTimes(1);
    expect(productApi.uploadProductMedia).toHaveBeenCalledTimes(4);
    expect(productApi.uploadProductMedia).toHaveBeenLastCalledWith('draft-1', input.pendingUploads[1].file, false, 'BACK');
    expect(productApi.submitProductForReview).not.toHaveBeenCalled();
    expect(stored(input.taskId)).toMatchObject({ status: 'saved', message: 'Draft saved', progress: 100 });
    expect(getRetryableProductPublishJob(input.taskId)).toBeUndefined();
    clearRetryableProductPublishJob(input.taskId);
  });

  it('retains media order when a publish retries after the draft uploads have completed', async () => {
    const input = { ...draftInput(), finalStatus: 'ACTIVE' as const };
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'draft-1' } as never);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValueOnce({ id: 'front-id' } as never)
      .mockResolvedValueOnce({ id: 'back-id' } as never);
    vi.mocked(productApi.updateProduct).mockRejectedValueOnce(new Error('offline'));
    await runProductPublishJob(input);
    const retry = getRetryableProductPublishJob(input.taskId)!;
    vi.mocked(productApi.updateProduct).mockResolvedValue({ id: 'draft-1' } as never);
    await runProductPublishJob(retry);
    expect(productApi.createProduct).toHaveBeenCalledTimes(1);
    expect(productApi.uploadProductMedia).toHaveBeenCalledTimes(2);
    expect(productApi.updateProduct).toHaveBeenLastCalledWith('draft-1', expect.objectContaining({
      status: 'ACTIVE', media: [
        { fileUploadId: 'front-id', viewSlot: 'FRONT', orderIndex: 0 },
        { fileUploadId: 'back-id', viewSlot: 'BACK', orderIndex: 1 },
      ],
    }));
  });
});

describe('product launch with custom ordering and stock', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  function launchInput() {
    const { id } = createPublishTask({ title: 'floral', ownerId: 'owner-1', entity: 'product' });
    return { taskId: id, ownerId: 'owner-1', title: 'floral', finalStatus: 'ACTIVE' as const,
      payload: { title: 'floral', status: 'ACTIVE', price: 100, totalStock: 4 } as Parameters<typeof runProductPublishJob>[0]['payload'],
      pendingUploads: [
        { file: new File(['front'], 'front.jpg', { type: 'image/jpeg' }), isPrimary: true, viewSlot: 'FRONT' as const },
      ],
      pendingCustomOrderDraft: { requiredMeasurementKeys: ['chest'] } as never,
    };
  }

  it('sends the stock version from the created product with the final update', async () => {
    const input = launchInput();
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'product-1', stockVersion: 'v-created' } as never);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValue({ id: 'front-id' } as never);
    vi.mocked(customOrderConfigurationsApi.createFabricRuleBasis).mockResolvedValue({ id: 'basis-1' } as never);
    vi.mocked(customOrderConfigurationsApi.create).mockResolvedValue({} as never);
    vi.mocked(productApi.updateProduct).mockResolvedValue({ id: 'product-1' } as never);
    await runProductPublishJob(input);
    expect(productApi.updateProduct).toHaveBeenCalledWith('product-1', expect.objectContaining({
      status: 'ACTIVE', expectedStockVersion: 'v-created',
    }));
    expect(productApi.getProduct).not.toHaveBeenCalled();
    expect(stored(input.taskId)?.message).toBe('In review');
  });

  it('retries a failed final update without creating the custom-order setup twice', async () => {
    const input = launchInput();
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'product-1', stockVersion: 'v-created' } as never);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValue({ id: 'front-id' } as never);
    vi.mocked(customOrderConfigurationsApi.createFabricRuleBasis).mockResolvedValue({ id: 'basis-1' } as never);
    vi.mocked(customOrderConfigurationsApi.create).mockResolvedValue({} as never);
    vi.mocked(productApi.updateProduct).mockRejectedValueOnce({
      response: { status: 409, data: { message: 'Stock changed while you were editing. Reload the product before saving.' } },
    });
    await runProductPublishJob(input);
    expect(stored(input.taskId)?.message).toContain('Stock changed while you were editing');
    const retry = getRetryableProductPublishJob(input.taskId)!;
    expect(retry.customOrderConfigured).toBe(true);
    vi.mocked(productApi.getProduct).mockResolvedValue({ id: 'product-1', stockVersion: 'v-fresh' } as never);
    vi.mocked(productApi.updateProduct).mockResolvedValue({ id: 'product-1' } as never);
    await runProductPublishJob(retry);
    expect(customOrderConfigurationsApi.createFabricRuleBasis).toHaveBeenCalledTimes(1);
    expect(customOrderConfigurationsApi.create).toHaveBeenCalledTimes(1);
    expect(productApi.updateProduct).toHaveBeenLastCalledWith('product-1', expect.objectContaining({
      expectedStockVersion: 'v-fresh',
    }));
    expect(stored(input.taskId)?.message).toBe('In review');
  });

  it('treats a custom-order setup the server already has as done and reuses the basis', async () => {
    const input = launchInput();
    vi.mocked(productApi.createProduct).mockResolvedValue({ id: 'product-1', stockVersion: 'v-created' } as never);
    vi.mocked(productApi.uploadProductMedia).mockResolvedValue({ id: 'front-id' } as never);
    vi.mocked(customOrderConfigurationsApi.createFabricRuleBasis).mockResolvedValue({ id: 'basis-1' } as never);
    vi.mocked(customOrderConfigurationsApi.create)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce({ response: { status: 409, data: { code: 'CUSTOM_ORDER_CONFIGURATION_EXISTS' } } });
    vi.mocked(productApi.getProduct).mockResolvedValue({ id: 'product-1', stockVersion: 'v-created' } as never);
    vi.mocked(productApi.updateProduct).mockResolvedValue({ id: 'product-1' } as never);
    await runProductPublishJob(input);
    const retry = getRetryableProductPublishJob(input.taskId)!;
    expect(retry.customOrderBasisId).toBe('basis-1');
    await runProductPublishJob(retry);
    expect(customOrderConfigurationsApi.createFabricRuleBasis).toHaveBeenCalledTimes(1);
    expect(customOrderConfigurationsApi.create).toHaveBeenLastCalledWith(expect.objectContaining({
      fabricRuleBasisId: 'basis-1', sourceId: 'product-1',
    }));
    expect(stored(input.taskId)?.message).toBe('In review');
  });
});

describe('standalone create acknowledgement', () => {
  it('does not offer another create when the first response was not received', async () => {
    vi.clearAllMocks();
    const { id } = task();
    vi.mocked(productApi.createProduct).mockRejectedValueOnce(new Error('response unavailable'));
    await runProductPublishJob({
      ownerId: scope.ownerId, taskId: id, title: 'Synthetic product',
      payload: { title: 'Synthetic product' } as never, finalStatus: 'DRAFT', pendingUploads: [],
    });
    expect(productApi.createProduct).toHaveBeenCalledTimes(1);
    expect(productApi.uploadProductMedia).not.toHaveBeenCalled();
    expect(getRetryableProductPublishJob(id)).toBeUndefined();
    expect(stored(id)?.status).toBe('failed');
  });
});

describe('durable product restart', () => {
  const fakeLock = () => vi.stubGlobal('navigator', {
    locks: { request: (_name: string, _options: unknown, work: (lock: object) => unknown) => work({}) },
  });
  it('refuses to replay a pending write or a record for another owner', async () => {
    vi.clearAllMocks();
    fakeLock();
    try {
      const { id } = task();
      const record = { ownerId: scope.ownerId, taskId: id, updatedAt: Date.now(), blocked: true, value: { ownerId: scope.ownerId, taskId: id } };
      vi.mocked(readProductRestart).mockResolvedValueOnce(record);
      await expect(resumeSavedProductUpload(id, scope.ownerId)).resolves.toBe(false);
      vi.mocked(readProductRestart).mockResolvedValueOnce({ ...record, blocked: false, value: { ...record.value, ownerId: 'other' } });
      await expect(resumeSavedProductUpload(id, scope.ownerId)).resolves.toBe(false);
      expect(productApi.createProduct).not.toHaveBeenCalled();
      expect(productApi.uploadProductMedia).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('resumes known draft at the last acknowledged media index', async () => {
    vi.clearAllMocks();
    fakeLock();
    try {
      const { id } = task();
      const pending = new File(['fixture'], 'back.webp', { type: 'image/webp' });
      vi.mocked(readProductRestart).mockResolvedValueOnce({
        ownerId: scope.ownerId, taskId: id, updatedAt: Date.now(), blocked: false,
        value: { ownerId: scope.ownerId, taskId: id, title: 'Synthetic',
          payload: { title: 'Synthetic' }, finalStatus: 'DRAFT', existingProductId: 'known-1',
          completedUploadIds: ['already-uploaded'],
          pendingUploads: [{ file: new File(['fixture'], 'front.webp'), isPrimary: true, viewSlot: 'front' },
            { file: pending, isPrimary: false, viewSlot: 'back' }] },
      });
      vi.mocked(productApi.uploadProductMedia).mockResolvedValueOnce({ id: 'known-back' } as never);
      await expect(resumeSavedProductUpload(id, scope.ownerId)).resolves.toBe(true);
      expect(productApi.createProduct).not.toHaveBeenCalled();
      expect(productApi.uploadProductMedia).toHaveBeenCalledExactlyOnceWith('known-1', pending, false, 'back');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
