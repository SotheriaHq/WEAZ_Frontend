import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, '../pages/Runway.tsx'), 'utf8');

describe('Runway design focus heading', () => {
  it('keeps the design name for screen readers only, because the design panel already shows it', () => {
    const heading = source.split('\n').find((line) => line.includes('data-testid="runway-focus-heading"')) ?? '';
    expect(heading).toContain("isDesignFocus ? 'sr-only' : 'truncate text-sm font-semibold'");
    expect(heading).toContain('Pinned to');
  });
});
