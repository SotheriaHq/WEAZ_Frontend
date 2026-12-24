import { describe, expect, it } from 'vitest';
import {
  PRIVATE_QUERY_ROOTS,
  isPersistableWiezQueryKey,
  queryKeys,
} from './queryKeys';

describe('isPersistableWiezQueryKey', () => {
  it('keeps profile and owner catalog caches in memory only', () => {
    for (const key of [queryKeys.reviews.brand('brand_1'), queryKeys.reviews.mine(), ['patches', 'user_1', 'owner'], ['saved', 'me'], queryKeys.brand.myDrafts('user_1'), ['brand', 'draft-collections'], queryKeys.brand.collections('user_1', { visibility: 'private' }), queryKeys.brand.profile('brand_1')]) expect(isPersistableWiezQueryKey(key)).toBe(false);
  });

  it('persists public category metadata, not personalized or dynamic feeds', () => {
    expect(isPersistableWiezQueryKey(queryKeys.runway.feed())).toBe(false);
    expect(isPersistableWiezQueryKey([...queryKeys.runway.feed(), 'guest'])).toBe(false);
    expect(isPersistableWiezQueryKey([...queryKeys.runway.feed(), 'actor-a'])).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.runway.feedCategories())).toBe(true);
  });

  it('keeps PII and money off disk', () => {
    expect(isPersistableWiezQueryKey(['profile', 'orders', 'me'])).toBe(false);
    expect(isPersistableWiezQueryKey(['orders', 'detail', 'order_1'])).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.brand.finance('user_1'))).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.auth.profile())).toBe(false);
    expect(isPersistableWiezQueryKey(queryKeys.messaging.inbox('user_1'))).toBe(false);
  });

  it("keeps Studio data out of durable storage", () => {
    expect(isPersistableWiezQueryKey(['store', 'management', 'status', 'user_1'])).toBe(false);
    expect(isPersistableWiezQueryKey(['store', 'panel', 'products', 'user_1', 1, 12])).toBe(false);
    expect(isPersistableWiezQueryKey(['store', 'product', 'product_1'])).toBe(false);
    expect(isPersistableWiezQueryKey(['dashboard', 'home', 'user_1', '30d'])).toBe(false);
    expect(isPersistableWiezQueryKey(['dashboard', 'analytics', 'user_1', '30d'])).toBe(false);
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

  it('purges private in-memory data on logout too', () => {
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
      expect(isPersistableWiezQueryKey(key)).toBe(false);
      expect(PRIVATE_QUERY_ROOTS.has(String(key[0]))).toBe(true);
    }
  });
});
