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

export interface BaggedSelection { size: string | null; color: string | null; quantity: number }
type BagLine = { productId: string; selectedSize?: string | null; selectedColor?: string | null; quantity: number };

/** Every size and colour of this product in the bag. The server names only the newest one. */
export function baggedSelectionsOf(productId: string, lines: readonly BagLine[], status: BagStatus): BaggedSelection[] {
  const found = lines.filter(line => line.productId === productId)
    .map(line => ({ size: line.selectedSize || null, color: line.selectedColor || null, quantity: line.quantity }));
  const newest = { size: status.standard.selectedSize || null, color: status.standard.selectedColor || null, quantity: status.standard.quantity ?? 0 };
  if (status.standard.alreadyBagged && !found.some(row => row.size === newest.size && row.color === newest.color)) found.push(newest);
  return found;
}

/**
 * A size or colour that isn't in the bag yet is a new piece, so having another
 * one there must not stop it. Only the same choice, or a product with nothing
 * to choose, counts as already bagged.
 */
export function canBagAnotherSelection(status: BagStatus, bagged: readonly BaggedSelection[], size?: string | null, color?: string | null): boolean {
  const { available, requiresSize, requiresColor, sizes = [], colors = [] } = status.standard;
  if (!available || (sizes.length < 2 && colors.length < 2)) return false;
  const complete = (!requiresSize || Boolean(size)) && (!requiresColor || Boolean(color));
  return !complete || !bagged.some(row => row.size === (size || null) && row.color === (color || null));
}

/** For the options window: knows every bagged choice, and leaves the size open rather than repeating the last one. */
export const withBaggedSelections = (status: BagStatus, bagged: BaggedSelection[]): BagStatus => bagged.length === 0 ? status : ({
  ...status,
  standard: {
    ...status.standard,
    baggedSelections: bagged,
    selectedSize: (status.standard.sizes ?? []).length > 1 ? null : status.standard.selectedSize,
  },
});

export const getExistingSelectionQuantity = (status: BagStatus | null, size: string | null, color: string | null) =>
  status?.standard.baggedSelections
    ? validStock(status.standard.baggedSelections.find(row => row.size === size && row.color === color)?.quantity ?? 0) ?? 0
    : status?.standard.alreadyBagged && (status.standard.selectedSize || null) === size &&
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
