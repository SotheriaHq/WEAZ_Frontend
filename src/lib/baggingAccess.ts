import type { AuthUserDto } from '@/types/auth';

export function isBrandAccountBlockedFromBagging(
  user?: Pick<AuthUserDto, 'type'> | null,
): boolean {
  return user?.type === 'BRAND';
}

export const BRAND_BAG_BLOCKED_MESSAGE =
  'Brand accounts cannot bag items. Use a buyer account to shop.';
