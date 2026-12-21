const { readFileSync } = require('node:fs');
const stripTypeScript = (code) => {
  const { stripTypeScriptTypes } = require('node:module');
  if (stripTypeScriptTypes) return stripTypeScriptTypes(code);
  return require('typescript').transpileModule(code, { compilerOptions: { target: 9, module: 99 } }).outputText;
};
const { test } = require('node:test');
const assert = require('node:assert/strict');

const source = readFileSync('src/pages/studio/products/EditProduct.tsx', 'utf8');
const start = source.indexOf('  const processAndUploadFiles =');
const end = source.indexOf('  const handleMediaFilesSelected', start);
const handler = stripTypeScript(source.slice(start, end));

function harness(edit = false) {
  const input = new File(['original'], 'original.jpg', { type: 'image/jpeg' });
  const processed = new File(['converted'], 'converted.jpg', { type: 'image/jpeg' });
  let resolve;
  const deferred = new Promise((done) => { resolve = done; });
  let pending = [];
  let previews = [];
  let uploads = 0;
  const currentMediaCandidates = { current: new Set() };
  const preparingMediaRef = { current: false };
  const options = {
    canAddMoreMedia: true,
    maxMediaCount: 5,
    toast: { info() {}, error() {}, success() {} },
    productId: edit ? 'product' : undefined,
    isEditMode: edit,
    hasPrimaryMedia: false,
    pendingUploadSlotRef: { current: null },
    currentMediaCandidates,
    removedMediaCandidates: { current: new Set() },
    preparingMediaRef,
    setPreparingMedia() {},
    preprocessProductMediaFiles: () => deferred,
    pushMediaPreviews: ([file]) => {
      pending = [{ id: 'pending', tempId: 'pending', file, previewUrl: 'blob:local' }];
      previews = [{ id: 'pending', url: 'blob:local' }];
      return pending;
    },
    normalizePending: (items) => items,
    normalizePrimary: (items) => items,
    setPendingMediaFiles: (fn) => { pending = fn(pending); },
    setMediaUrls: (fn) => { previews = fn(previews); },
    productApi: { uploadProductMedia: async () => { uploads++; throw new Error('unexpected'); } },
  };
  const run = new Function(...Object.keys(options), handler + '\nreturn processAndUploadFiles;')(...Object.values(options));
  return { run, input, processed, resolve, preparingMediaRef, currentMediaCandidates, state: () => ({ pending, previews, uploads }) };
}

test('adds a local preview and guards save while preparation is unresolved', async () => {
  const model = harness();
  const outcome = model.run([model.input]);
  assert.equal(model.state().previews[0].url, 'blob:local');
  assert.equal(model.preparingMediaRef.current, true);
  assert.match(source, /if \(preparingMediaRef\.current\) {\s+toast\.info\("Wait for your images to finish preparing before saving\."\);\s+return;/);
  model.resolve([model.processed]);
  await outcome;
  assert.equal(model.state().pending[0].file, model.processed);
  assert.equal(model.preparingMediaRef.current, false);
});

test('discards rejected media that appeared optimistically', async () => {
  const model = harness();
  const outcome = model.run([model.input]);
  assert.equal(model.state().previews.length, 1);
  model.resolve([null]);
  await outcome;
  assert.equal(model.state().previews.length, 0);
  assert.equal(model.state().pending.length, 0);
});

test('does not upload an edit candidate removed during preparation', async () => {
  const model = harness(true);
  const outcome = model.run([model.input]);
  assert.equal(model.state().previews.length, 1);
  model.currentMediaCandidates.current.delete('pending');
  model.resolve([model.processed]);
  await outcome;
  assert.equal(model.state().uploads, 0);
});
