import { describe, expect, it } from 'vitest';
import { opensProfileOrders, withProfileOrder } from './profileOrderLink';

const opens = (query: string) => opensProfileOrders(new URLSearchParams(query));

describe('profile order links', () => {
  it('opens Orders for a complete link and for one saved without the tab', () => {
    expect(opens('tab=orders')).toBe(true);
    expect(opens('tab=orders&kind=standard&orderId=order-1')).toBe(true);
    expect(opens('kind=standard&orderId=order-1')).toBe(true);
    expect(opens('kind=custom&orderId=order-1')).toBe(true);
  });

  it('leaves other profile links on their own tab', () => {
    expect(opens('')).toBe(false);
    expect(opens('kind=standard')).toBe(false);
    expect(opens('kind=other&orderId=order-1')).toBe(false);
    expect(opens('orderId=order-1')).toBe(false);
    expect(opens('tab=fits&kind=standard&orderId=order-1')).toBe(false);
  });

  it('writes an address that opens the same order after a reload', () => {
    const next = withProfileOrder(new URLSearchParams('status=completed'), { kind: 'custom', id: 'order-2' });
    expect(next.toString()).toBe('status=completed&tab=orders&kind=custom&orderId=order-2');
    expect(opensProfileOrders(next)).toBe(true);
  });
});
