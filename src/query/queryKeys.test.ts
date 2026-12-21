import { describe, expect, it } from 'vitest';
import {
  PRIVATE_QUERY_ROOTS,
  isPersistableWiezQueryKey,
  queryKeys,
} from './queryKeys';

describe('isPersistableWiezQueryKey', () => {
  it('persists the profile tabs users round-trip between', () => {
    expect(isPersistableWiezQueryKey(queryKeys.reviews.brand('brand_1'))).toBe(true);
    expect(isPersistableWiezQueryKey(queryKeys.reviews.mine())).toBe(true);
    expect(isPersistableWiezQueryKey(['patches', 'user_1', 'owner'])).toBe(true);
    expect(isPersistableWiezQueryKey(['saved', 'me'])).toBe(true);
  });

  it('persists every owner catalog tab, drafts included', () => {
    expect(isPersistableWiezQueryKey(queryKeys.brand.myDrafts('user_1'))).toBe(true);
    expect(isPersistableWiezQueryKey(['brand', 'draft-collections'])).toBe(true);
    expect(
      isPersistableWiezQueryKey(queryKeys.brand.collections('user_1', { visibility: 'private' })),
    ).toBe(true);
    expect(isPersistableWiezQueryKey(queryKeys.brand.profile('brand_1'))).toBe(true);
  });

  it('persists the public Runway feed after its market-key rename', () => {
    expect(isPersistableWiezQueryKey(queryKeys.runway.feed())).toBe(true);
    expect(isPersistableWiezQueryKey(queryKeys.runway.feedCategories())).toBe(true);
  });

  it('keeps PII and money off disk', () => {
    expect(isPersistableWiezQueryKey(['profile', 'orders', 'me'])).toBe(false);
    expect(isPersistableWiezQueryKey(['orders', 'detail', 'order_1'])).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.brand.finance('user_1'))).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.auth.profile())).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.messaging.inbox('user_1'))).toBe(false);
  });

  it("persists Studio's own screens so a fresh WebView document paints them", () => {
    expect(isPersistableWiezQueryKey(['store', 'management', 'status', 'user_1'])).toBe(true);
    expect(isPersistableWiezQueryKey(['store', 'panel', 'products', 'user_1', 1, 12])).toBe(true);
    expect(isPersistableWiezQueryKey(['store', 'product', 'product_1'])).toBe(true);
    expect(isPersistableWiezQueryKey(['dashboard', 'home', 'user_1', '30d'])).toBe(true);
    expect(isPersistableWiezQueryKey(['dashboard', 'analytics', 'user_1', '30d'])).toBe(true);
  });

  it("keeps Studio orders, customers and messages off disk", () => {
    expect(isPersistableWiezQueryKey(['studio', 'orders', 'brand_1', 1, 'all', ''])).toBe(false);
    expect(isPersistableWiezQueryKey(['store', 'customers', 'brand_1'])).toBe(false);
    expect(isPersistableWiezQueryKey(['dashboard', 'customers', 'user_1'])).toBe(false);
  });

  it('does not persist per-card saved probes', () => {
    expect(isPersistableWiezQueryKey(queryKeys.saved.status('DESIGN', 'd_1'))).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.saved.batch('DESIGN', ['d_1']))).toBe(false);
  });

  it('purges on logout everything it is willing to persist', () => {
    const persistablePrivateSamples: ReadonlyArray<readonly unknown[]> = [
      queryKeys.reviews.brand('brand_1'),
      queryKeys.reviews.mine(),
      ['patches', 'user_1', 'owner'],
      ['saved', 'me'],
      queryKeys.brand.myDrafts('user_1'),
      queryKeys.brand.collections('user_1', { visibility: 'private' }),
      queryKeys.brand.profile('brand_1'),
      ['store', 'management', 'status', 'user_1'],
      ['store', 'panel', 'products', 'user_1'],
      ['dashboard', 'home', 'user_1', '30d'],
      ['dashboard', 'analytics', 'user_1', '30d'],
    ];

    for (const key of persistablePrivateSamples) {
      expect(isPersistableWiezQueryKey(key)).toBe(true);
      expect(PRIVATE_QUERY_ROOTS.has(String(key[0]))).toBe(true);
    }
  });
});
