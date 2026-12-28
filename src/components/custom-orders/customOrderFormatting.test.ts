import { describe, expect, it } from 'vitest';
import {
  customOrderDetailLabel,
  customOrderOverdueNote,
  customOrderPlainLabel,
  formatMeasurementSnapshotValue,
  plainCustomOrderValue,
} from './customOrderFormatting';

describe('formatMeasurementSnapshotValue', () => {
  it('preserves recorded values without guessing their units', () => {
    expect([178, 84, 91.25, '36.50'].map(formatMeasurementSnapshotValue)).toEqual(['178', '84', '91.25', '36.50']);
  });

  it('keeps missing values distinct from recorded zero', () => {
    expect([undefined, null, '', 0].map(formatMeasurementSnapshotValue)).toEqual(['—', '—', '—', '0']);
  });
});

describe('customOrderPlainLabel', () => {
  it('turns known custom order codes into plain words', () => {
    expect(customOrderPlainLabel('EXTENSION_REQUESTED')).toBe('Extra time requested');
    expect(customOrderPlainLabel('UNREASONABLE_DELAY')).toBe('Unreasonable delay');
    expect(customOrderPlainLabel('IN_PRODUCTION')).toBe('In production');
  });

  it('falls back to sentence-cased words for unknown codes', () => {
    expect(customOrderPlainLabel('SOME_NEW_EVENT_TYPE')).toBe('Some new event type');
    expect(customOrderPlainLabel('')).toBe('');
  });
});

describe('plainCustomOrderValue', () => {
  it('replaces codes in nested values and keeps other text', () => {
    expect(
      plainCustomOrderValue({
        reason: 'UNREASONABLE_DELAY',
        history: [{ status: 'IN_PRODUCTION' }],
        note: 'Moved to IN_PRODUCTION today',
        currency: 'NGN',
        days: 3,
      }),
    ).toEqual({
      reason: 'Unreasonable delay',
      history: [{ status: 'In production' }],
      note: 'Moved to in production today',
      currency: 'NGN',
      days: 3,
    });
  });
});

describe('customOrderDetailLabel', () => {
  it('words the extra time request details plainly', () => {
    expect(customOrderDetailLabel('targetType')).toBe('Extra time for');
    expect(customOrderDetailLabel('respondByAt')).toBe('Reply by');
    expect(customOrderDetailLabel('requestedExtraDays')).toBe('Extra days asked');
    expect(plainCustomOrderValue({ targetType: 'PRODUCTION' })).toEqual({ targetType: 'Production' });
  });

  it('leaves unknown details to the usual wording', () => {
    expect(customOrderDetailLabel('note')).toBeNull();
  });
});

describe('customOrderOverdueNote', () => {
  const now = new Date('2026-12-26T12:00:00.000Z');

  it('marks an unfinished order whose production deadline has passed', () => {
    expect(customOrderOverdueNote('IN_PRODUCTION', '2026-12-20T09:00:00.000Z', now)).toMatch(/^Overdue since /);
    expect(customOrderOverdueNote('ACCEPTED', '2026-12-20T09:00:00.000Z', now)).toMatch(/^Overdue since /);
  });

  it('stays quiet before the deadline, once production is done, or with no deadline', () => {
    expect(customOrderOverdueNote('IN_PRODUCTION', '2026-12-30T09:00:00.000Z', now)).toBeNull();
    expect(customOrderOverdueNote('READY_FOR_DISPATCH', '2026-12-20T09:00:00.000Z', now)).toBeNull();
    expect(customOrderOverdueNote('COMPLETED', '2026-12-20T09:00:00.000Z', now)).toBeNull();
    expect(customOrderOverdueNote('IN_PRODUCTION', null, now)).toBeNull();
  });
});
