export const LOW_STOCK_LIMIT = 3;

export type LowStockInput = {
  totalStock?: number | null;
  sizes?: ReadonlyArray<string> | null;
  sizeStock?: unknown;
  variants?: ReadonlyArray<{
    size?: string | null;
    color?: string | null;
    stock?: number | null;
  }> | null;
};

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isSize = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const sizedVariantsOf = (product: LowStockInput) =>
  (product.variants ?? []).filter((variant) => isSize(variant?.size) && isCount(variant.stock));

const sizeStockOf = (product: LowStockInput): Record<string, unknown> =>
  product.sizeStock && typeof product.sizeStock === 'object' && !Array.isArray(product.sizeStock)
    ? (product.sizeStock as Record<string, unknown>)
    : {};

export const isLowStockCount = (stock: number | null | undefined): stock is number =>
  isCount(stock) && stock > 0 && stock <= LOW_STOCK_LIMIT;

export const getStockSizes = (product: LowStockInput): string[] => {
  const variantSizes = sizedVariantsOf(product).map((variant) => String(variant.size));
  if (variantSizes.length > 0) return [...new Set(variantSizes)];
  const sizes = (product.sizes ?? []).filter(isSize);
  return sizes.length > 0 ? [...new Set(sizes)] : Object.keys(sizeStockOf(product)).filter(isSize);
};

export const getKnownSizeStock = (
  product: LowStockInput,
  size: string,
  color?: string | null,
): number | null => {
  const variants = sizedVariantsOf(product);
  if (variants.length > 0) {
    return variants.reduce(
      (sum, variant) =>
        variant.size === size && (!color || variant.color === color)
          ? sum + Math.max(0, Number(variant.stock))
          : sum,
      0,
    );
  }
  const sizeStock = sizeStockOf(product);
  const stock = Object.hasOwn(sizeStock, size) ? sizeStock[size] : null;
  return isCount(stock) ? stock : null;
};

export const getLowSizeCount = (
  product: LowStockInput,
  size: string,
  color?: string | null,
): number | null => {
  const stock = getKnownSizeStock(product, size, color);
  return isLowStockCount(stock) ? stock : null;
};

export const getUnsizedLowCount = (product: LowStockInput): number | null =>
  getStockSizes(product).length === 0 && isLowStockCount(product.totalStock)
    ? product.totalStock
    : null;

export const hasLowStock = (product: LowStockInput): boolean => {
  if (isCount(product.totalStock) && product.totalStock <= 0) return false;
  const known = getStockSizes(product)
    .map((size) => getKnownSizeStock(product, size))
    .filter((stock) => stock !== null);
  return known.length > 0 ? known.some(isLowStockCount) : isLowStockCount(product.totalStock);
};
