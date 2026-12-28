import { describe, expect, it } from 'vitest';
import {
  customOrderBrandActivityDetails,
  customOrderBrandActivityLabel,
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

describe('brand timeline wording (ORDER-06)', () => {
  it('uses the actual queue step as title and omits only redundant internal fields and missing details', () => {
    const payload = { kind: 'QUEUE_PLACED', sequence: 1, counterDays: null, orderId: 'internal', message: 'Payment captured.', targetType: 'PRODUCTION', grantedDays: 0 };
    expect(customOrderBrandActivityLabel('QUEUE_UPDATED', payload)).toBe('Paid and in the queue');
    expect(customOrderBrandActivityDetails('QUEUE_UPDATED', payload)).toEqual({
      message: 'Payment captured.', targetType: 'Production', grantedDays: 0,
    });
    expect(payload.sequence).toBe(1);
  });

  it('keeps meaningful history and handles an unrecognized queue event without exposing raw codes', () => {
    expect(customOrderBrandActivityLabel('QUEUE_UPDATED', { kind: 'NEW_QUEUE_EVENT' })).toBe('Queue updated');
    expect(customOrderBrandActivityDetails('EXTENSION_REQUESTED', { targetType: 'PRODUCTION', requestedExtraDays: 2, counterDays: null, note: '' })).toEqual({
      targetType: 'Production', requestedExtraDays: 2,
    });
    expect(customOrderBrandActivityLabel('PROGRESS_STAGE_CHANGED', { stage: 'DESIGN_MODE' })).toBe('Design Mode');
    expect(customOrderBrandActivityDetails('PROGRESS_STAGE_CHANGED', { stage: 'DESIGN_MODE', note: 'Sewing underway' })).toEqual({ note: 'Sewing underway' });
  });

  it('uses plain extension and exception-review activity while preserving meaningful details', () => {
    const extension = { sequence: 2, targetType: 'PRODUCTION', requestedExtraDays: 3, reason: 'Fixture delay', respondByAt: '2026-12-29T12:00:00Z' };
    expect(customOrderBrandActivityDetails('EXTENSION_REQUESTED', extension)).toEqual({
      targetType: 'Production', requestedExtraDays: 3, reason: 'Fixture delay', respondByAt: '2026-12-29T12:00:00Z',
    });
    expect(extension.sequence).toBe(2);
    const exception = { kind: 'EXCEPTION_REVIEW_REQUEST', status: 'NEW', requestedQuoteTotal: null, reason: 'Fixture review' };
    expect(customOrderBrandActivityLabel('ADMIN_ESCALATED', exception)).toBe('Exception review requested');
    expect(customOrderBrandActivityDetails('ADMIN_ESCALATED', exception)).toEqual({ status: 'NEW', reason: 'Fixture review' });
    expect(customOrderBrandActivityDetails('OTHER_EVENT', { sequence: 0 })).toEqual({ sequence: 0 });
  });
});
