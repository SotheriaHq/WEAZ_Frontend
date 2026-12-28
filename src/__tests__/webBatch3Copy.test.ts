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
    expect(read('src/pages/SearchResultsPage.tsx')).not.toContain('inspect a different entity type');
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

describe('batch 3 second round', () => {
  it('traps focus and closes on Escape in the wishlist and bag panels (D2-110, D2-112)', () => {
    const wishlist = read('src/components/designs/WishlistDrawer.tsx');
    expect(wishlist).toContain('useFocusTrap({ active: isOpen && isAuthenticated, containerRef: panelRef');
    expect(wishlist).toContain('ref={panelRef}');
    const bag = read('src/components/designs/CartDrawer.tsx');
    expect(bag).toContain('useFocusTrap({ active: drawerOpen && !pageMode, containerRef: drawerRef');
    expect(bag).toContain('ref={drawerRef}');
  });

  it('sends an empty checkout to the bag page, not Runway (D2-103)', () => {
    const checkout = read('src/pages/checkout/CheckoutPage.tsx');
    expect(checkout).toContain("navigate('/bag', { replace: true })");
    expect(checkout).not.toContain("navigate('/', { replace: true })");
  });

  it('keeps unfinished pages out of the menus (D2-108, D2-113)', () => {
    const side = read('src/components/SideBar.tsx');
    expect(side).not.toContain("label: 'History'");
    expect(side).not.toContain("label: 'Watch Later'");
    expect(side).not.toContain("label: 'Trending'");
    const settings = read('src/components/settings/SettingsSidebar.tsx');
    expect(settings).toContain('unfinished: true');
    expect(settings).toContain('!item.unfinished &&');
  });
});

describe('plan price review (PC-BR1, PC-BR3)', () => {
  const billing = () => read('src/pages/settings/SubscriptionBillingSettings.tsx');
  it('says the identity check passed and what comes next, and offers a fresh price only after expiry', () => {
    const page = billing();
    expect(page).toContain('Identity check passed. This price is held for five minutes: tick the box below to agree, then pay.');
    expect(page).toContain("{quoteExpired ? (\n                <Button variant=\"secondary\" disabled={busy} onClick={() => void loadPreview(selectedTier)}>Review fresh price</Button>");
  });
  it('shows a refused plan payment in a notice that stays open', () => {
    const page = billing();
    expect(page).toContain("title: 'Payment not started'");
    expect(page).toContain('showNotice({');
  });
});

describe('store category row keeps Sort on screen (D2-79)', () => {
  it('lets the category chips shrink and scroll instead of widening the row', () => {
    expect(read('src/components/catalog/CatalogShopTab.tsx')).toContain('<div className={`min-w-0 flex-1 transition-all');
  });
});
