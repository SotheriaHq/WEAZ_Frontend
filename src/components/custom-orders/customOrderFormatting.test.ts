import { describe, expect, it } from 'vitest';
import { formatMeasurementSnapshotValue } from './customOrderFormatting';

describe('formatMeasurementSnapshotValue', () => {
  it('preserves recorded values without guessing their units', () => {
    expect([178, 84, 91.25, '36.50'].map(formatMeasurementSnapshotValue)).toEqual(['178', '84', '91.25', '36.50']);
  });

  it('keeps missing values distinct from recorded zero', () => {
    expect([undefined, null, '', 0].map(formatMeasurementSnapshotValue)).toEqual(['—', '—', '—', '0']);
  });
});
