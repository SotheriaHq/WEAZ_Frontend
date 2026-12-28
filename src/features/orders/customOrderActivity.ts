import type { CustomOrderProgressEvent, CustomOrderTimelineEvent } from '@/api/CustomOrderApi';
import { customOrderPlainLabel, humanizeCustomOrderToken } from '@/components/custom-orders/customOrderFormatting';

/** What a queue step means for the shopper. The server sends one event type for all of them. */
const QUEUE_STEPS: Record<string, string> = {
  QUEUE_PLACED: 'Paid and in the queue',
  QUEUE_UP_NEXT: 'Next in line',
  QUEUE_ACTIVE: 'The brand can start',
  QUEUE_RETAINED: 'You kept your place',
  QUEUE_CANCELLED: 'Order cancelled',
  ORDER_REFUND_REQUESTED: 'Refund started',
  ORDER_PARTIAL_REFUND_REQUESTED: 'Partial refund started',
  QUEUE_REFUND_NEEDS_ATTENTION: 'ARU is checking this refund',
  QUEUE_REFUND_PROCESSED: 'Refund sent',
};

/** The refund box above says who to write to, so this step doesn't repeat it. */
const STEPS_WITHOUT_TEXT = new Set(['QUEUE_REFUND_NEEDS_ATTENTION']);

export type CustomOrderActivityEntry = { id: string; label: string; detail: string; occurredAt: string };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const timelineEntry = (event: CustomOrderTimelineEvent): CustomOrderActivityEntry => {
  const base = { id: `timeline-${event.id}`, occurredAt: event.createdAt };
  if (event.eventType !== 'QUEUE_UPDATED') return { ...base, label: customOrderPlainLabel(event.eventType), detail: '' };
  const kind = text(event.payloadJson?.kind);
  return {
    ...base,
    label: QUEUE_STEPS[kind] ?? 'Queue updated',
    detail: STEPS_WITHOUT_TEXT.has(kind) ? '' : text(event.payloadJson?.message),
  };
};

/** Everything that happened on a custom order, newest first, in the shopper's words. */
export const customOrderActivity = (
  progress: CustomOrderProgressEvent[],
  timeline: CustomOrderTimelineEvent[],
): CustomOrderActivityEntry[] =>
  [
    ...progress.map((event) => ({
      id: `progress-${event.id}`,
      label: humanizeCustomOrderToken(event.stage),
      detail: event.note || 'Progress stage updated',
      occurredAt: event.changedAt,
    })),
    ...timeline.map(timelineEntry),
  ].sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime());
