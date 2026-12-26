import type { ProductDto } from '@/api/ProductApi';
import type { BagStatus } from '@/api/StoreApi';

export const BAG_SELECTOR_MAX_QUANTITY = 10;
export interface BagStockRejection {
  kind: 'BAG_STOCK_REJECTED';
  message: string;
  available: number;
}

export function classifyBagStockRejection(error: unknown): BagStockRejection | null {
  const response = (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  if (response?.status !== 400 || typeof response.data?.message !== 'string') return null;
  const message = response.data.message;
  if (message === 'Selected variant is not available') return { kind: 'BAG_STOCK_REJECTED', message, available: 0 };
  const matched = /^Only (\d+) items available(?: for the selected variant| in size .+)?$/.exec(message);
  if (!matched) return null;
  const available = Number(matched[1]);
  return Number.isSafeInteger(available) ? { kind: 'BAG_STOCK_REJECTED', message, available } : null;
}

export function isBagStockRejection(error: unknown): error is BagStockRejection {
  const value = error as Partial<BagStockRejection> | null;
  return value?.kind === 'BAG_STOCK_REJECTED' && typeof value.message === 'string' &&
    Number.isSafeInteger(value.available) && Number(value.available) >= 0;
}

const validStock = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;

export const getExistingSelectionQuantity = (status: BagStatus | null, size: string | null, color: string | null) =>
  status?.standard.alreadyBagged && (status.standard.selectedSize || null) === size &&
  (status.standard.selectedColor || null) === color ? validStock(status.standard.quantity) ?? 0 : 0;

export const boundAdditionalQuantity = (available: number, alreadyInBag: number) =>
  Math.max(0, Math.min(BAG_SELECTOR_MAX_QUANTITY, available - alreadyInBag));

export function getBagSelectorQuantityLimit(product: ProductDto | null, status: BagStatus | null, size: string | null, color: string | null): number | null {
  if (!product || !status || (status.standard.requiresSize && !size) || (status.standard.requiresColor && !color)) return null;
  const variants = Array.isArray(product.variants) ? product.variants : null;
  if (!variants) return null;
  const variant = variants.find(row => (row.size || null) === size && (row.color || null) === color);
  if (variants.length > 0 && !variant) return 0;
  const existing = getExistingSelectionQuantity(status, size, color);
  if (product.trackInventory === false || product.allowBackorders === true) return Math.max(0, BAG_SELECTOR_MAX_QUANTITY - existing);
  if (product.trackInventory !== true || product.allowBackorders !== false) return null;
  const stock = variant ? validStock(variant.stock) : size && product.sizeStock ? validStock(product.sizeStock[size] ?? 0) : validStock(product.totalStock);
  return stock === null ? null : boundAdditionalQuantity(stock, existing);
}
