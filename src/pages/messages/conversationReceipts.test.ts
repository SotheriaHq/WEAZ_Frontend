import { describe, expect, it } from 'vitest';
import {
  applyConversationDelivered,
  applyConversationRead,
  conversationReceiptState,
  extractSentMessageId,
  markConversationSent,
} from './conversationReceipts';

const mine = (id: string, deliveryStatus: 'SENT' | 'DELIVERED' | 'READ') => ({
  id,
  senderUserId: 'me',
  isMine: true,
  deliveryStatus,
});

const list = [
  { id: 'a', lastMessage: mine('m-a', 'SENT') },
  { id: 'b', lastMessage: mine('m-b', 'DELIVERED') },
  { id: 'c', lastMessage: { id: 'm-c', senderUserId: 'them', isMine: false, deliveryStatus: null } },
  { id: 'd', lastMessage: null },
  { id: 'e', lastMessage: mine('m-e', 'READ') },
];

describe('conversationReceipts', () => {
  it('shows a tick only when I sent the last message', () => {
    expect(conversationReceiptState(list[0])).toBe('SENT');
    expect(conversationReceiptState(list[2])).toBeNull();
    expect(conversationReceiptState(list[3])).toBeNull();
  });

  it('moves a sent row to delivered without walking a read row back', () => {
    const next = applyConversationDelivered(list, ['m-a', 'm-c', 'm-e']);
    expect(next[0].lastMessage?.deliveryStatus).toBe('DELIVERED');
    expect(next[2]).toBe(list[2]);
    expect(next[4].lastMessage?.deliveryStatus).toBe('READ');
  });

  it('ignores deliveries of older messages', () => {
    expect(applyConversationDelivered(list, ['older'])).toBe(list);
    expect(applyConversationDelivered(list, undefined)).toBe(list);
  });

  it('marks the row read when someone else reads my last message', () => {
    const next = applyConversationRead(list, 'm-b', 'them', 'me');
    expect(next[1].lastMessage?.deliveryStatus).toBe('READ');
    expect(applyConversationRead(list, 'm-b', 'me', 'me')).toBe(list);
    expect(applyConversationRead(list, 'm-b', 'them', null)).toBe(list);
  });

  it('records the sent message so later receipts can find it', () => {
    const row = markConversationSent({ id: 'x', lastMessage: null }, 'm-new', 'me');
    expect(row.lastMessage).toEqual({ id: 'm-new', senderUserId: 'me', isMine: true, deliveryStatus: 'SENT' });
    expect(markConversationSent(list[2], null, 'me')).toBe(list[2]);
  });

  it('reads the message id from a send response', () => {
    expect(extractSentMessageId({ message: { id: 'm1' }, replay: false })).toBe('m1');
    expect(extractSentMessageId({ id: 'thread' })).toBeNull();
    expect(extractSentMessageId(null)).toBeNull();
  });
});
