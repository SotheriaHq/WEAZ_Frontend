import type { ProductVariant } from '@/api/ProductApi';

export const PRODUCT_VARIANT_SIZE_OPTIONS = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "XXXL",
  "XXXXL",
] as const;

const PRODUCT_VARIANT_SIZE_ALIAS_MAP: Record<string, string> = {
  XSM: "XS",
  "2XL": "XXL",
  "3XL": "XXXL",
  "4XL": "XXXXL",
};

export const PRODUCT_VARIANT_SIZE_LABELS = PRODUCT_VARIANT_SIZE_OPTIONS.join(", ");

export const normalizeProductVariantSize = (
  value: string | null | undefined,
): string | null => {
  const normalized = String(value ?? "").trim();
  if (!normalized) return null;
  const compact = normalized.toUpperCase().replace(/[\s-]+/g, "");
  const aliased = PRODUCT_VARIANT_SIZE_ALIAS_MAP[compact] ?? compact;
  return PRODUCT_VARIANT_SIZE_OPTIONS.includes(
    aliased as (typeof PRODUCT_VARIANT_SIZE_OPTIONS)[number],
  )
    ? aliased
    : null;
};

const variantKey = (size: string, color: string | null | undefined) =>
  JSON.stringify([size, (color ?? '').trim().replace(/\s+/g, ' ').toLowerCase()]);

export function hasDuplicateProductVariants(
  variants: ReadonlyArray<{ size?: string | null; color?: string | null }>,
): boolean {
  const seen = new Set<string>();
  for (const variant of variants) {
    const size = normalizeProductVariantSize(variant.size);
    if (!size) continue; // Unsupported or missing sizes have their own publish errors.
    const key = variantKey(size, variant.color);
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}


/** Only complete, distinct size/colour options count toward publish readiness. */
export function getProductVariantReadiness(variants: ReadonlyArray<ProductVariant>) {
  const completed = new Set<string>();
  let hasInvalidVariants = false;
  for (const variant of variants) {
    const size = normalizeProductVariantSize(variant.size);
    if (!size || !Number.isInteger(variant.stock) || variant.stock < 0) {
      hasInvalidVariants = true;
      continue;
    }
    completed.add(variantKey(size, variant.color));
  }
  return {
    completedCount: completed.size,
    hasInvalidVariants,
    hasDuplicateVariants: hasDuplicateProductVariants(variants),
  };
}

const isUntouchedPlaceholder = (variant: ProductVariant) =>
  !variant.id && !variant.size?.trim() && !variant.sku?.trim() &&
  variant.price === undefined && variant.stock === 0;

export function appendProductVariantSizes(
  variants: ProductVariant[],
  matchesGroup: (variant: ProductVariant) => boolean,
  sizes: string[],
  color: string,
  colorGroupId: string,
): ProductVariant[] {
  const existing = variants.filter(matchesGroup);
  const existingSizes = new Set(existing.map((variant) => normalizeProductVariantSize(variant.size)));
  const newSizes = [...new Set(sizes.map(normalizeProductVariantSize))].filter(
    (size): size is string => Boolean(size) && !existingSizes.has(size),
  );
  if (newSizes.length === 0) return variants;
  const added = newSizes.map((size) => ({
    size, color, sku: '', price: undefined, stock: 0, colorGroupId,
  }));
  // Reuse the sole untouched seed row rather than leaving a blank sixth row.
  // Existing/persisted or partially edited rows are never discarded.
  const placeholder = existing.length === 1 && isUntouchedPlaceholder(existing[0]) ? existing[0] : null;
  return placeholder
    ? [...variants.map((variant) => variant === placeholder ? added[0] : variant), ...added.slice(1)]
    : [...variants, ...added];
}
