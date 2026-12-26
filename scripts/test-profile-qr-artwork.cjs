const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const encoder = require('qrcode-generator');
const { Module } = require('node:module');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src/utils/profileQrArtwork.ts');
const js = ts.transpileModule(fs.readFileSync(source, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const mod = new Module(source, module);
mod.filename = source;
mod.paths = module.paths;
mod._compile(js, source);
const { buildProfileQrArtwork, buildProfileQrWithUsername, drawProfileQrArtwork, PROFILE_QR_QUIET_MODULES, isProfileQrReservedCell } = mod.exports;
assert.equal(PROFILE_QR_QUIET_MODULES, 4);
const links = [
  ['https://weaz.me/u/aru', '@aru'],
  ['https://weaz.me/brand/demo', '@demo'],
  ['https://sit.weaz.me/u/sample', '@sample'],
  ['https://weaz.me/u/the02liners', '@the02liners'],
  ['https://weaz.me/brands/8f46e58a-8ef5-407a-a1e4-ce88f26aabc6', null],
  ['https://weaz.me/u/' + 'synthetic-very-long-handle-'.repeat(6), '@long'],
  ['https://weaz.me/u/%E6%97%A5%E6%9C%AC', '@日本'],
  ['https://weaz.me/u/日本', '@日本'],
];
const fixtures = [];
for (const [value, handle] of links) {
  for (const size of [240, 270, 540]) {
    const artwork = buildProfileQrArtwork(value, handle, size);
    const raw = encoder(0, artwork.correction);
    raw.addData(Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join(''), 'Byte');
    raw.make();
    assert.equal(raw.getModuleCount(), artwork.modules);
    for (let row = 0; row < artwork.modules; row++) for (let col = 0; col < artwork.modules; col++) {
      if (artwork.rendered[row][col] !== Number(raw.isDark(row, col))) {
        assert.ok(artwork.center);
        assert.equal(isProfileQrReservedCell(artwork.modules, row, col), false);
        assert.ok(row >= artwork.center.top && row < artwork.center.top + artwork.center.height);
        assert.ok(col >= artwork.center.left && col < artwork.center.left + artwork.center.width);
      }
    }
    if (artwork.center) {
      assert.equal(artwork.correction, 'H');
      assert.ok(artwork.center.fontSize * size / (artwork.modules + 8) >= 8);
      assert.equal(artwork.center.touchedPerBlock.reduce((a,b)=>a+b,0), artwork.center.touchedCodewords);
    }
    const calls = [];
    const context = {};
    for (const key of ['fillRect','save','restore','beginPath','rect','clip','fillText']) {
      context[key] = (...args) => calls.push([key, ...args]);
    }
    const canvas = { width: 0, height: 0, getContext: () => context };
    drawProfileQrArtwork(canvas, artwork, size);
    assert.deepEqual(calls[0], ['fillRect', 0, 0, size, size]);
    assert.equal(canvas.width,size);
    assert.equal(canvas.height,size);
    assert.equal(calls.filter(x=>x[0]==='fillText').length, artwork.center ? 1 : 0);
    assert.equal(calls.filter(x=>x[0]==='clip').length, artwork.center ? 1 : 0);
    fixtures.push({value,size,artwork,rendered:artwork.rendered});
  }
}
const measureLabel = (text, size) => Array.from(text).length * size * .57;
const insideFixtures = [
  ['https://weaz.me/u/aru', '@aru'],
  ['https://weaz.me/u/fixtureatelier', '@fixtureatelier'],
  ['https://weaz.me/brand/fixture-atelier', '@fixture-atelier'],
  ['https://weaz.me/u/' + 'long'.repeat(35), '@long'],
  ['https://weaz.me/u/fixture', '@' + 'very-long-'.repeat(6)],
];
for (const [value, handle] of insideFixtures) {
  for (const size of [256, 270, 960]) {
    const artwork = buildProfileQrWithUsername(value, handle, size, measureLabel);
    const raw = encoder(0, artwork.correction);
    raw.addData(Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join(''), 'Byte');
    raw.make();
    assert.equal(raw.getModuleCount(), artwork.modules);
    const center = artwork.center;
    if (handle === '@aru') assert.equal(center?.text, handle);
    if (value.includes('long'.repeat(35))) assert.equal(center, null);
    if (center) {
      assert.ok(center.placed);
      assert.ok(center.text === handle || (center.text.endsWith('…') && handle.startsWith(center.text.slice(0,-1))));
      assert.equal(center.touchedPerBlock.reduce((a,b)=>a+b,0), center.touchedCodewords);
      const version = (artwork.modules - 17) / 4;
      const parity = (artwork.correction === 'H' ? [17,28,22,16,22,28] : [13,22,18,26,18,24])[version-1];
      assert.ok(center.touchedPerBlock.every(count => count <= Math.floor(parity/4)));
      assert.ok(center.fontSize * size / (artwork.modules + 8) >= 9);
    }
    for (let row=0; row<artwork.modules; row++) for (let col=0; col<artwork.modules; col++) {
      const covered = center && row>=center.top && row<center.top+center.height && col>=center.left && col<center.left+center.width;
      if (covered) assert.equal(isProfileQrReservedCell(artwork.modules,row,col),false);
      if (!covered) assert.equal(artwork.rendered[row][col], Number(raw.isDark(row,col)));
    }
    const calls = [];
    const context = Object.fromEntries(['fillRect','save','restore','beginPath','rect','clip','fillText'].map(key=>[key,(...args)=>calls.push([key,...args])]));
    drawProfileQrArtwork({getContext:()=>context}, artwork, 960);
    assert.equal(calls.filter(call=>call[0]==='fillText').length, center?1:0);
    assert.equal(calls.filter(call=>call[0]==='clip').length, center?1:0);
  }
}

assert.ok(fixtures.some(x => x.artwork.center));
assert.ok(fixtures.some(x => !x.artwork.center));
const sourceComponent = fs.readFileSync(path.join(root,'src/components/qr/BrandedQRCode.tsx'),'utf8');
assert.match(sourceComponent,/compactProfile && profileArtwork/);
assert.match(sourceComponent,/drawProfileQrArtwork\(canvas, profileArtwork, exportSize, WIEZ_FG_COLOR\)/);
assert.match(sourceComponent,/handle && !usernameInside && !profileArtwork\?\.center/);
assert.match(sourceComponent,/if \(centerHandle\) drawQrCenterLabel\(canvas, centerHandle, \{ fgColor, bgColor \}, false\)/);
// Local paired checkout: independently validate every reserved cell against
// the pinned native encoder, not merely the same Web predicate.
const nativeEncoder = process.env.PROFILE_QR_NATIVE_ENCODER;
if (nativeEncoder) {
  const native = require(nativeEncoder);
  for (let version = 1; version <= 6; version++) {
    const m = native.create('A', {version, errorCorrectionLevel:'H'}).modules;
    for (let row = 0; row < m.size; row++) for (let col = 0; col < m.size; col++) {
      assert.equal(isProfileQrReservedCell(m.size,row,col), Boolean(m.isReserved(row,col)),
        `reserved cell mismatch v${version} ${row},${col}`);
    }
  }
}
if (process.argv.includes('--fixtures')) process.stdout.write(JSON.stringify(fixtures));
else console.log(`Web profile QR geometry contract passed: ${fixtures.length} symbols; ${fixtures.filter(x=>x.artwork.center).length} guarded centers.`);
