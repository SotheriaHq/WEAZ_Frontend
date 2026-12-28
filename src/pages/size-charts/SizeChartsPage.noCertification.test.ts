import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Size Charts claims', () => {
  it('makes no certification claim the business does not hold', () => {
    const source = readFileSync('src/pages/size-charts/SizeChartsPage.tsx', 'utf8');
    expect(source).not.toMatch(/certified/i);
    expect(source).not.toMatch(/ISO 8559-1:2017/);
  });
});
