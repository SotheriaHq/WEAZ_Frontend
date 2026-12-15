import type { AuthUserDto } from '@/types/auth';

export function isBrandAccountBlockedFromBagging(
  user?: Pick<AuthUserDto, 'type'> | null,
): boolean {
  return user?.type === 'BRAND';
}

export const BRAND_BAG_BLOCKED_MESSAGE =
  'Brand accounts cannot bag items. Use a buyer account to shop.';

export const BRAND_ORDERS_OFF_MESSAGE =
  'Orders are off. This brand is not verified yet.';

export function areBrandOrdersOff(
  source?: { acceptsOrders?: boolean | null } | null,
): boolean {
  return source?.acceptsOrders === false;
}
