import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('web batch 3 wording and Studio rules', () => {
  it('tells the shopper that production is paused during a review (PC-D17)', () => {
    const panel = read('src/components/custom-orders/DelayDisputePanel.tsx');
    expect(panel).not.toContain('told to keep working');
    expect(panel).toContain('paused while ARU reviews your report');
  });

  it('uses plain words on empty search and a failed brand load (D2-54, D2-73)', () => {
    expect(read('src/pages/SearchResultsPage.tsx')).toContain('Try a shorter word, or look in another tab.');
    expect(read('src/components/catalog/ProfileLayout.tsx')).toContain('Wait a minute, then try again.');
  });

  it('closes the Studio order panel outside Orders (PC-D13)', () => {
    expect(read('src/pages/studio/StudioHome.tsx')).toContain("if (key !== 'orders')");
    const orders = read('src/pages/dashboard/OrderManagement.tsx');
    expect(orders).toContain('selectedOrder && brandId && !outsideOrdersSection');
    expect(orders).toContain('chatOrder && brandId && !outsideOrdersSection');
  });

  it('offers no lifecycle step during a dispute and names what is locked on a finished order (PC-D16)', () => {
    const detail = read('src/pages/studio/StudioCustomOrderDetailPage.tsx');
    expect(detail).toContain('if (openDisputeCount > 0) return [];');
    expect(detail).toContain("'Production updates are locked'");
  });
});

describe('one order number everywhere (D2-92)', () => {
  it('shows the same 8-character number in the order list as on the order page', () => {
    const panel = read('src/pages/profile/tabs/OrdersPanel.tsx');
    expect(panel).not.toContain('#ORD-');
    expect(panel).toContain('#{order.id.slice(0, 8).toUpperCase()}');
  });
});
