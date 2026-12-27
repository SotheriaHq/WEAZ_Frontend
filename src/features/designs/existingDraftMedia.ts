import type { CompletionDto, PresignEntry } from '@/api/DesignApi';
import type { MediaItem } from '@/types/media';
import { normalizeDesignMediaResponse } from '@/utils/designMediaNormalization';
import { toBackendMediaViewSlot } from '@/utils/contentIntegrity';

type DraftRow = { remoteId: string; fileId?: string; viewSlot: string };
export type ExistingDraftMediaBaseline = {
  designId: string;
  status: string;
  draftVersion?: number;
  coverId?: string;
  rows: DraftRow[];
};

type LocalMedia = MediaItem & { file: File };
type PreparedMedia = { file: File; viewSlot: string };
type PendingBatch = {
  designId: string;
  scope: string;
  signature: string;
  baseline: ExistingDraftMediaBaseline;
  prepared: PreparedMedia[];
  key: string;
  uploads?: PresignEntry[];
  completed: Map<number, CompletionDto>;
};

export type ExistingDraftMediaSession = { current?: PendingBatch; inFlight?: boolean };
export type DraftMediaPersistenceDeps = {
  read: (designId: string) => Promise<unknown>;
  prepare: (items: LocalMedia[]) => Promise<PreparedMedia[]>;
  initialize: (designId: string, items: PreparedMedia[]) => Promise<{ designId?: string; uploads: PresignEntry[] }>;
  upload: (entry: PresignEntry, file: File) => Promise<void>;
  finalize: (designId: string, completed: CompletionDto[], options: {
    coverIndex?: number; coverMediaId?: string; draftVersion?: number; idempotencyKey: string;
  }) => Promise<unknown>;
  idempotencyKey: () => string;
  currentScope: () => string;
};

const record = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : {};

export function readExistingDraftMediaBaseline(detail: unknown, designId: string): ExistingDraftMediaBaseline {
  const data = record(detail);
  if (String(data.designId ?? data.id ?? data.legacyCollectionId ?? data.collectionId ?? '') !== designId) {
    throw new Error('The saved design could not be confirmed. Reopen the correct design before saving.');
  }
  const rows = normalizeDesignMediaResponse(detail).map((media, index) => {
    if (!media.remoteId) throw new Error('Existing visual assets could not be identified. Reopen the design before saving.');
    return { remoteId: media.remoteId, fileId: media.fileId, viewSlot: toBackendMediaViewSlot(media.viewSlot, index) };
  });
  if (new Set(rows.map(row => row.remoteId)).size !== rows.length) {
    throw new Error('Existing visual assets could not be identified. Reopen the design before saving.');
  }
  return {
    designId,
    status: String(data.publicationStatus ?? data.status ?? '').toUpperCase(),
    draftVersion: typeof data.draftVersion === 'number' ? data.draftVersion : undefined,
    coverId: typeof data.coverMediaId === 'string' && data.coverMediaId ? data.coverMediaId : undefined,
    rows,
  };
}

const sameSavedRows = (a: DraftRow[], b: DraftRow[]) =>
  a.length === b.length && a.every((row, index) => row.remoteId === b[index].remoteId &&
    row.fileId === b[index].fileId && row.viewSlot === b[index].viewSlot);

function assertAppendOnly(baseline: ExistingDraftMediaBaseline, items: MediaItem[]) {
  if (items.length < baseline.rows.length || baseline.rows.some((row, index) =>
    items[index]?.remoteId !== row.remoteId || toBackendMediaViewSlot(items[index]?.viewSlot, index) !== row.viewSlot)) {
    throw new Error('Existing visual assets were removed, reordered or changed roles. That change is not saved. Restore their original order before continuing.');
  }
  const additions = items.slice(baseline.rows.length);
  if (additions.some(item => item.remoteId || !(item.file instanceof File))) {
    throw new Error('A new visual asset is not ready to upload. Keep the existing media and select the file again.');
  }
  return additions as LocalMedia[];
}

function verifyAttached(
  baseline: ExistingDraftMediaBaseline,
  current: ExistingDraftMediaBaseline,
  uploads: PresignEntry[],
  additions: LocalMedia[],
  coverIndex: number,
) {
  if (current.status !== 'DRAFT' || current.rows.length !== baseline.rows.length + uploads.length ||
      !sameSavedRows(baseline.rows, current.rows.slice(0, baseline.rows.length))) return false;
  if (!uploads.every((entry, index) => {
    const row = current.rows[baseline.rows.length + index];
    return row.fileId === entry.fileId &&
      row.viewSlot === toBackendMediaViewSlot(additions[index].viewSlot, baseline.rows.length + index);
  })) return false;
  return current.coverId === current.rows[coverIndex]?.remoteId;
}

/**
 * Append local assets to a single existing DRAFT. Never create another design.
 * The batch is retained in memory across failures: retry original presigns and
 * the same finalize idempotency key; do not allocate again after an ambiguous
 * initialization. A fresh owner read proves the exact durable IDs/roles/cover.
 */
export async function persistExistingDraftMedia(
  baseline: ExistingDraftMediaBaseline,
  items: MediaItem[],
  coverIndex: number,
  session: ExistingDraftMediaSession,
  deps: DraftMediaPersistenceDeps,
): Promise<ExistingDraftMediaBaseline> {
  if (session.inFlight) throw new Error('Visual assets are already being saved. Wait for the current attempt.');
  session.inFlight = true;
  try {
    return await persistBatch(baseline, items, coverIndex, session, deps);
  } finally {
    session.inFlight = false;
  }
}

async function persistBatch(
  baseline: ExistingDraftMediaBaseline,
  items: MediaItem[],
  coverIndex: number,
  session: ExistingDraftMediaSession,
  deps: DraftMediaPersistenceDeps,
): Promise<ExistingDraftMediaBaseline> {
  const scope = deps.currentScope();
  const assertScope = () => {
    if (deps.currentScope() !== scope) throw new Error('Your session changed. Reopen the design before saving.');
  };
  const additions = assertAppendOnly(baseline, items);
  if (!additions.length) {
    if (session.current) throw new Error('An earlier media upload needs confirmation. Restore the attempted files before retrying.');
    if (items[coverIndex]?.remoteId !== (baseline.coverId ?? baseline.rows[0]?.remoteId) && items.length) {
      throw new Error('Cover-only changes to saved visual assets are not saved yet. Keep the original cover or add new media.');
    }
    return baseline;
  }
  if (baseline.status !== 'DRAFT') throw new Error('New visual assets can only be saved through this draft flow. No changes were published.');
  if (coverIndex < 0 || coverIndex >= items.length) throw new Error('Choose a valid cover image before saving.');
  const signature = JSON.stringify([items.map((item,index) => [item.id,toBackendMediaViewSlot(item.viewSlot,index)]),coverIndex]);
  let pending = session.current;
  if (pending && (pending.scope !== scope || pending.designId !== baseline.designId || pending.signature !== signature)) {
    throw new Error('An earlier media upload needs confirmation. Restore the attempted files and cover before retrying.');
  }
  const read = async () => {
    assertScope();
    const current = readExistingDraftMediaBaseline(await deps.read(baseline.designId), baseline.designId);
    assertScope();
    return current;
  };
  const current = await read();
  const verified = (snapshot: ExistingDraftMediaBaseline, batch: PendingBatch) =>
    batch.uploads && verifyAttached(batch.baseline, snapshot, batch.uploads, additions, coverIndex);
  if (pending && verified(current, pending)) {
    session.current = undefined;
    return current;
  }
  if (current.status !== 'DRAFT' || !sameSavedRows(baseline.rows,current.rows) || current.coverId !== baseline.coverId) {
    throw new Error('The saved visual assets changed in another session. Reopen the draft before applying changes.');
  }
  if (!pending) {
    const prepared = await deps.prepare(additions);
    assertScope();
    if (prepared.length !== additions.length) throw new Error('Not all visual assets could be prepared. Please retry.');
    pending = { designId: baseline.designId, scope, signature, baseline: current, prepared, key: deps.idempotencyKey(), completed: new Map() };
    session.current = pending;
    // Mark the attempt before requesting presigns. If its response is lost, no
    // safe pending-allocation lookup exists; never allocate a duplicate batch.
    let initialized: Awaited<ReturnType<DraftMediaPersistenceDeps['initialize']>>;
    try {
      initialized = await deps.initialize(baseline.designId, prepared);
    } catch {
      throw new Error('The upload allocation could not be confirmed. Your files remain in the editor; do not start another upload before checking the saved draft.');
    }
    assertScope();
    if (initialized.designId !== baseline.designId || initialized.uploads.length !== prepared.length ||
        new Set(initialized.uploads.map(entry => entry.fileId)).size !== prepared.length ||
        initialized.uploads.some(entry => !entry.fileId || !entry.expectedKey)) {
      throw new Error('The upload allocation could not be confirmed. Keep your draft open for recovery.');
    }
    pending.uploads = initialized.uploads;
  }
  if (!pending.uploads) {
    throw new Error('The earlier upload allocation could not be confirmed. Do not start another upload; reopen after checking the saved draft.');
  }
  const uploads = pending.uploads;
  const batch = pending;
  const results = await Promise.allSettled(uploads.map(async (entry, index) => {
    if (batch.completed.has(index)) return;
    const prepared = batch.prepared[index];
    assertScope();
    await deps.upload(entry, prepared.file);
    assertScope();
    batch.completed.set(index, {
      fileId: entry.fileId,
      s3Key: entry.expectedKey,
      actualSize: prepared.file.size,
      actualMimeType: prepared.file.type,
      viewSlot: prepared.viewSlot,
    });
  }));
  const failure = results.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;

  const completions = uploads.map((_,index) => batch.completed.get(index)!);
  const existingCoverId = items[coverIndex]?.remoteId;
  try {
    assertScope();
    await deps.finalize(baseline.designId, completions, {
      ...(existingCoverId ? { coverMediaId: existingCoverId } : { coverIndex }),
      draftVersion: batch.baseline.draftVersion,
      idempotencyKey: batch.key,
    });
  } catch (error) {
    // The response may be lost after association. Only exact owner readback
    // can turn that into success, never an empty metadata-only response.
    try {
      const confirmed = await read();
      if (verified(confirmed, batch)) {
        session.current = undefined;
        return confirmed;
      }
    } catch { /* keep pending batch for an exact retry */ }
    throw error;
  }
  const confirmed = await read();
  if (!verified(confirmed, batch)) {
    throw new Error('The saved draft did not confirm every visual asset and cover. Your files are still in the editor; retry to check the same upload.');
  }
  session.current = undefined;
  return confirmed;
}
