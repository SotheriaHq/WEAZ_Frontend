import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('main buttons use the Start Shopping design and Bag It keeps its seal (D2-89, D2-111)', () => {
  it('styles the named main buttons with btn-frost-primary', () => {
    expect(read('src/components/designs/WishlistDrawer.tsx')).toMatch(/btn-frost-primary[^"]*"\s*>\s*Explore Collections/);
    expect(read('src/pages/profile/tabs/OrdersPanel.tsx')).toMatch(/btn-frost-primary[^"]*"\s*>\s*Upgrade Now/);
    expect(read('src/components/settings/tabs/SecuritySettings.tsx')).toContain('btn-frost-primary px-6 py-2');
    expect(read('src/components/settings/tabs/AccountSecuritySettings.tsx')).toContain('btn-frost-primary px-5 py-2.5');
    expect(read('src/components/commerce/ProductTile.tsx')).toContain("'wiez-bag-heartbeat btn-frost-primary text-white");
  });

  it('puts the bag seal on the collection Bag It buttons', () => {
    for (const path of ['src/components/collections/CollectionMetadata.tsx', 'src/components/collections/CollectionCartPreviewModal.tsx']) {
      const source = read(path);
      expect(source).toContain('<BagPulseIcon status="not_bagged" size={20} />');
      expect(source).not.toContain('<ShoppingCart');
    }
  });
});

describe('active plan and Runway brand line (PC-BR4, PC-BR5)', () => {
  it('shows the active plan by size and a bold underlined Active label', () => {
    const page = read('src/pages/settings/SubscriptionBillingSettings.tsx');
    expect(page).toContain("isCurrent ? 'order-first p-6 md:order-none md:z-10 md:scale-[1.05]'");
    expect(page).toContain('border-b-2 border-current pb-0.5 text-xs font-extrabold');
    expect(page).not.toContain('✓ ACTIVE');
  });
  it('shows a square brand picture and the brand name only on Runway', () => {
    const item = read('src/components/runway/RunwayReelsItem.tsx');
    expect(item).toContain('className="block h-10 w-10 overflow-hidden rounded-xl');
    expect(item).not.toContain('@{item.username}');
  });
});

describe('price ranges stay on one row (D2-120)', () => {
  it('keeps both Runway price bands from wrapping', () => {
    const view = read('src/components/designs/DesignViewModalContent.tsx');
    expect(view.match(/data-price-band="" className="whitespace-nowrap/g)?.length).toBe(2);
  });
});
