import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript module with no type declarations
import { BASELINE_PATH, countLiterals } from '../../scripts/color-literal-baseline.mjs';

const baseline: Record<string, number> = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));

describe('colour literals', () => {
  it('adds no new raw hex or rgb colours outside the design tokens', () => {
    const current: Record<string, number> = countLiterals();
    const grown = Object.entries(current)
      .filter(([file, n]) => n > (baseline[file] ?? 0))
      .map(([file, n]) => `${file}: ${baseline[file] ?? 0} -> ${n}`);
    expect(
      grown,
      'Use a colour token (Tailwind palette class, role class such as text-calm, or a CSS variable) instead of a raw colour. ' +
        'After removing literals, run `node scripts/color-literal-baseline.mjs --write` to lower the baseline.',
    ).toEqual([]);
  });
});
