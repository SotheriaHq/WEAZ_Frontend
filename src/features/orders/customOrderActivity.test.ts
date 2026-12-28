import { describe, expect, it } from 'vitest';
import type { CustomOrderTimelineEvent } from '@/api/CustomOrderApi';
import { customOrderActivity } from './customOrderActivity';

const queueEvent = (id: number, kind: string, message: string): CustomOrderTimelineEvent => ({
  id: String(id), actorType: 'SYSTEM', eventType: 'QUEUE_UPDATED', payloadJson: { kind, message },
  createdAt: new Date(Date.UTC(2026, 11, 1, id)).toISOString(),
});

describe('custom order activity (D2-199)', () => {
  it('says what each queue step was, with the words the server sent', () => {
    const entries = customOrderActivity([], [
      queueEvent(1, 'QUEUE_PLACED', 'Payment captured.'),
      queueEvent(2, 'QUEUE_CANCELLED', 'Your waiting custom order was cancelled.'),
      queueEvent(3, 'QUEUE_REFUND_NEEDS_ATTENTION', 'You can contact ARU through your order conversation.'),
    ]);
    expect(entries.map(({ label, detail }) => [label, detail])).toEqual([
      ['ARU is checking this refund', ''],
      ['Order cancelled', 'Your waiting custom order was cancelled.'],
      ['Paid and in the queue', 'Payment captured.'],
    ]);
  });

  it('keeps the latest steps of a long order', () => {
    const events = Array.from({ length: 14 }, (_, index) => queueEvent(index + 1, 'QUEUE_RETAINED', `Step ${index + 1}`));
    const entries = customOrderActivity([], events);
    expect(entries).toHaveLength(14);
    expect(entries[0].detail).toBe('Step 14');
  });

  it('uses plain words for the other events and an unknown queue step', () => {
    const entries = customOrderActivity([], [
      { id: 'a', actorType: 'BRAND', eventType: 'EXTENSION_REQUESTED', createdAt: '2026-12-02T00:00:00Z' },
      queueEvent(1, 'SOMETHING_NEW', ''),
    ]);
    expect(entries.map((entry) => entry.label)).toEqual(['Extra time requested', 'Queue updated']);
  });
});
