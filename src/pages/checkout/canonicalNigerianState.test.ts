import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/httpClient', () => ({ apiClient: {} }));

describe('canonicalNigerianState', () => {
  it.each([
    ['Lagos', 'Lagos'],
    ['Lagos State', 'Lagos'],
    ['  lagos   state ', 'Lagos'],
    ['Akwa Ibom State', 'Akwa Ibom'],
    ['Federal Capital Territory', 'FCT'],
    ['FCT, Abuja', 'FCT'],
    ['Lagoss', ''],
    ['', ''],
  ])('reads %p as %p', async (input, expected) => {
    const { canonicalNigerianState } = await import('./CheckoutPage');
    expect(canonicalNigerianState(input)).toBe(expected);
  });
});
