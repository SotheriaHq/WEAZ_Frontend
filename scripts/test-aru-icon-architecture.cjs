const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const webRoot = path.resolve(__dirname, '..');
const defsDir = path.join(webRoot, 'src', 'components', 'icons', 'definitions');
const typesFile = path.join(webRoot, 'src', 'components', 'icons', 'aruIconTypes.ts');
const sharedGradsFile = path.join(webRoot, 'src', 'components', 'icons', 'sharedGradients.ts');
const registryFile = path.join(webRoot, 'src', 'components', 'icons', 'aruIconRegistry.ts');
const rendererFile = path.join(webRoot, 'src', 'components', 'icons', 'AruIcon.tsx');

assert.ok(fs.existsSync(typesFile), 'aruIconTypes.ts missing');
assert.ok(fs.existsSync(sharedGradsFile), 'sharedGradients.ts missing');
assert.ok(fs.existsSync(registryFile), 'aruIconRegistry.ts missing');
assert.ok(fs.existsSync(rendererFile), 'AruIcon.tsx missing');

const files = fs.readdirSync(defsDir).filter((f) => f.endsWith('.ts')).sort();
assert.strictEqual(files.length, 40, `Expected exactly 40 canonical icon modules, got ${files.length}`);

let totalBytes = 0;
const seenNames = new Set();
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

for (const file of files) {
  const full = path.join(defsDir, file);
  const src = fs.readFileSync(full, 'utf8');
  totalBytes += Buffer.byteLength(src, 'utf8');
  assert.ok(!emojiRe.test(src), `Emoji literal forbidden inside ${file}`);
  assert.ok(!/['"]#[0-9a-fA-F]{3,8}['"]/.test(src), `Hardcoded hex forbidden inside ${file}; use iconColorPrimitives`);
  assert.ok(/viewBox":\s*"0 0 120 120"|viewBox:\s*'0 0 120 120'/.test(src), `${file} must use viewBox 0 0 120 120`);
  assert.ok(!/animation:\s*.*infinite|requestAnimationFrame|@keyframes/.test(src), `No continuous animation allowed in ${file}`);
  const nameMatch = src.match(/name:\s*'([^']+)'|"name":\s*"([^"]+)"/);
  const iconName = nameMatch?.[1] ?? nameMatch?.[2];
  assert.ok(iconName, `${file} missing icon name`);
  assert.ok(!seenNames.has(iconName), `Duplicate icon definition name: ${iconName}`);
  seenNames.add(iconName);
}

const rendererSrc = fs.readFileSync(rendererFile, 'utf8');
assert.ok(!/animation:\s*.*infinite|requestAnimationFrame/.test(rendererSrc), 'Renderer must not use continuous loops');
assert.ok(/useId\s*\(/.test(rendererSrc), 'Renderer must isolate SVG gradient and clipPath IDs via useId()');

console.log(`PASS Web ARU icon architecture: ${files.length} canonical icons (${totalBytes} bytes TS definitions, 0 duplicates).`);
