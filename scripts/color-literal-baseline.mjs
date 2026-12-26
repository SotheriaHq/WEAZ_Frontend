// Counts raw colour literals (hex and rgb()/rgba() with numbers) in app source
// files outside the design-system and styles folders. With --write it saves the
// counts as the baseline that src/__tests__/colorLiteralRatchet.test.ts checks.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export const ROOT = process.cwd();
export const BASELINE_PATH = join(ROOT, 'src/__tests__/fixtures/colorLiteralBaseline.json');
export const LITERAL = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*\d/g;
const SKIP_DIRS = new Set(['design-system', 'styles', '__tests__', 'fixtures']);

export function countLiterals() {
  const counts = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(full);
      } else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\.|\.spec\./.test(name)) {
        const n = (readFileSync(full, 'utf8').match(LITERAL) || []).length;
        if (n > 0) counts[relative(ROOT, full).split('\\').join('/')] = n;
      }
    }
  };
  walk(join(ROOT, 'src'));
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

if (process.argv.includes('--write')) {
  const counts = countLiterals();
  writeFileSync(BASELINE_PATH, `${JSON.stringify(counts, null, 2)}\n`);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`Saved ${total} colour literals across ${Object.keys(counts).length} files.`);
}
