const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const stripTypeScriptTypes = (code) => {
  const nativeStrip = require('node:module').stripTypeScriptTypes;
  if (nativeStrip) return nativeStrip(code);
  return require('typescript').transpileModule(code, { compilerOptions: { target: 9, module: 99 } }).outputText;
};
const source = readFileSync('src/pages/studio/products/EditProduct.tsx', 'utf8');
const handler = stripTypeScriptTypes(source.slice(
  source.indexOf('  const processAndUploadFiles ='),
  source.indexOf('  const handleMediaFilesSelected'),
));

function harness({ edit = false, occupied = [] } = {}) {
  const original = new File(['raw'], 'original.jpg', { type: 'image/jpeg' });
  const prepared = new File(['valid'], 'processed.jpg', { type: 'image/jpeg' });
  const revoked = [];
  const uploaded = [];
  const state = { visual: [], queued: [], busy: false, prepareCalls: 0 };
  const controls = { current: null };
  const mediaUrls = occupied.map((viewSlot, index) => ({ viewSlot, id: 'saved-' + index, isPrimary: index === 0 }));
  let done;
  const deferred = new Promise((resolve) => { done = resolve; });
  const names = ['FRONT', 'LEFT', 'RIGHT', 'BACK'];
  const context = {
    URL: { createObjectURL: () => 'blob:raw', revokeObjectURL: (url) => revoked.push(url) },
    preparingMediaRef: controls,
    submitLockRef: { current: false },
    saving: false,
    toast: { error() {}, success() {} },
    maxMediaCount: 4,
    mediaUrls,
    mediaBySlot: new Map(mediaUrls.map((item) => [item.viewSlot, item])),
    canAddMoreMedia: mediaUrls.length < 4,
    hasPrimaryMedia: mediaUrls.length > 0,
    MEDIA_VIEW_SLOT_OPTIONS: names.map((value) => ({ value })),
    normalizeMediaViewSlot(slot, index) { return slot || names[index]; },
    setPreparingMedia: (value) => { state.busy = value; },
    setPreparingPreviews: (value) => { state.visual = value; },
    preprocessProductMediaFiles: () => { state.prepareCalls += 1; return deferred; },
    pushMediaPreviews: (files, options) => {
      state.queued = files.map((file, idx) => ({ file, viewSlot: options.requestedSlot ?? 'FRONT', isPrimary: options.makePrimary, tempId: 'pending-' + idx }));
      return state.queued;
    },
    setMediaUrls: (update) => { state.media = update(state.queued.map((pending) => ({ ...pending, id: pending.tempId }))); },
    setPendingMediaFiles() {},
    normalizePrimary: (items) => items,
    syncPersistedMediaIds() {},
    notifyProductStudioSync() {},
    isEditMode: edit,
    productId: edit ? 'demo' : undefined,
    productApi: { uploadProductMedia: async (id, file, primary, slot) => {
      uploaded.push({ id, file, primary, slot });
      return { id: 'persisted', url: 'uploaded-image', viewSlot: slot };
    } },
  };
  const run = new Function(...Object.keys(context), handler + '\nreturn processAndUploadFiles;')(...Object.values(context));
  return { run, original, prepared, done, state, controls, revoked, uploaded };
}

test('renders a local photo before the promise settles without staging raw bytes for save', async () => {
  const h = harness();
  const action = h.run([h.original]);
  assert.equal(h.state.visual[0].url, 'blob:raw');
  assert.equal(h.state.visual[0].viewSlot, 'FRONT');
  assert.equal(h.state.visual[0].isPrimary, true);
  assert.equal(h.state.busy, true);
  assert.equal(h.state.queued.length, 0);
  assert.equal(source.match(/if \(preparingMediaRef.current\) {\s+toast.info\("Wait for your images to finish preparing before saving\."\);\s+return;/g)?.length, 2);
  h.done([h.prepared]);
  await action;
  assert.equal(h.state.queued[0].file, h.prepared);
  assert.equal(h.state.busy, false);
  assert.deepEqual(h.revoked, ['blob:raw']);
});

test('invalid replacement or second pick preserves existing image without upload or deletion', async () => {
  const h = harness({ edit: true, occupied: ['FRONT','LEFT','RIGHT','BACK'] });
  let deletes = 0;
  const replace = async () => { deletes += 1; return true; };
  const action = h.run([h.original], 'RIGHT', replace);
  assert.equal(h.state.visual[0].viewSlot, 'RIGHT');
  await h.run([h.original], 'LEFT', replace);
  assert.equal(h.state.prepareCalls, 1);
  assert.equal(deletes, 0);
  h.done([]);
  await action;
  assert.equal(deletes, 0);
  assert.equal(h.uploaded.length, 0);
  assert.equal(h.state.visual.length, 0);
  assert.deepEqual(h.revoked, ['blob:raw']);
});

test('valid replacement at capacity persists normalized bytes to the selected role', async () => {
  const h = harness({ edit: true, occupied: ['FRONT','LEFT','RIGHT','BACK'] });
  let deletes = 0;
  const action = h.run([h.original], 'RIGHT', async () => { deletes += 1; return true; });
  h.done([h.prepared]);
  await action;
  assert.equal(deletes, 1);
  assert.deepEqual(h.uploaded, [{ id: 'demo', file: h.prepared, primary: false, slot: 'RIGHT' }]);
  assert.equal(h.state.media[0].viewSlot, 'RIGHT');
  assert.equal(h.state.media[0].id, 'persisted');
});

test('failed removal prevents upload in that slot', async () => {
  const h = harness({ edit: true, occupied: ['FRONT'] });
  const action = h.run([h.original], 'FRONT', async () => false);
  h.done([h.prepared]);
  await action;
  assert.equal(h.uploaded.length, 0);
  assert.equal(h.state.visual.length, 0);
});

test('scope departure discards preparation completion', async () => {
  const h = harness({ edit: true });
  const action = h.run([h.original], 'FRONT');
  h.controls.current = null;
  h.done([h.prepared]);
  await action;
  assert.equal(h.state.queued.length, 0);
  assert.equal(h.uploaded.length, 0);
});

test('replacement of a cover carries the cover flag with the role', async () => {
  const h = harness({ edit: true, occupied: ['FRONT', 'LEFT'] });
  const action = h.run([h.original], 'FRONT', async () => true);
  assert.equal(h.state.visual[0].isPrimary, true);
  h.done([h.prepared]);
  await action;
  assert.equal(h.uploaded[0].slot, 'FRONT');
  assert.equal(h.uploaded[0].primary, true);
});

test('carousel clamps against visible media, and slot input cannot delete existing media', () => {
  assert.match(source, /lastDisplayMediaIndex = Math.max\(0, displayMedia.length - 1\)/);
  assert.match(source, /displayedCarouselIndex = Math.min\(carouselIndex, lastDisplayMediaIndex\)/);
  assert.match(source, /src=\{displayMedia\[displayedCarouselIndex\].url\}/);
  const inputHandler = source.slice(source.indexOf('  const handleMediaFilesSelected'), source.indexOf('  const handleSwapMediaSlots'));
  assert.match(inputHandler, /if \(targetSlot && mediaBySlot.has\(targetSlot\)\) return/);
  assert.doesNotMatch(inputHandler, /handleDeleteMedia/);
});
