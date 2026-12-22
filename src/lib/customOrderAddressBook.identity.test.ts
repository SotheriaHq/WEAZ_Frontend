import { afterEach, expect, it, vi } from 'vitest';
import { loadDeliveryAddressBook, upsertCustomOrderAddress, upsertDeliveryAddress } from './customOrderAddressBook';

vi.mock('@/api/httpClient', () => ({ apiClient: {} }));
afterEach(() => localStorage.clear());

it('reuses saved identity for ID-less attempts but does not collapse another apartment', () => {
  const saved = { id: 'original', customerName: 'Test Shopper', contactEmail: 'fixture@example.com', phone: '+12025550142', street: '5 Test Street', apartment: 'A', postalCode: '10001', city: 'Lagos', state: 'Lagos', country: 'Nigeria' };
  upsertDeliveryAddress('test-shopper', saved);
  upsertDeliveryAddress('test-shopper', { ...saved, id: undefined, street: '5 TEST  STREET' });
  expect(loadDeliveryAddressBook('test-shopper').map((entry) => entry.id)).toEqual(['original']);
  upsertCustomOrderAddress('test-shopper', { ...saved, contactPhone: saved.phone });
  expect(loadDeliveryAddressBook('test-shopper')[0]).toMatchObject({ id: 'original', apartment: 'A', postalCode: '10001' });
  upsertDeliveryAddress('test-shopper', { ...saved, id: undefined, apartment: 'B' });
  expect(loadDeliveryAddressBook('test-shopper')).toHaveLength(2);
});
