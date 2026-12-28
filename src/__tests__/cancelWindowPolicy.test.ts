import { describe, expect, it } from 'vitest';
import { LEGAL_PAGES } from '@/pages/legal/legalDocuments';

const all = LEGAL_PAGES.map((page) => page.content).join('\n');

describe('standard order cancellation follows the brand window', () => {
  it('no longer promises a free cancel at any time before dispatch', () => {
    expect(all).not.toContain('at any point **prior to carrier dispatch**');
    expect(all).not.toContain('100% refund prior to dispatch');
  });

  it('names the brand cancellation window in the payment and buyer policies', () => {
    expect(all).toContain("only within the **Brand's own cancellation window**");
    expect(all).toContain("within the Brand's own cancellation window (none, 1, 6 or 24 hours after the order is placed, shown before payment)");
  });
});
