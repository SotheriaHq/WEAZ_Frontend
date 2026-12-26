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

export const MAX_PRODUCT_COLORWAY_LENGTH = 40;
export const PRODUCT_COLORWAY_LENGTH_ERROR = 'Keep each colorway to 40 characters or fewer.';
export const getProductColorwayError = (value?: string | null): string | undefined =>
  Array.from((value ?? '').trim()).length > MAX_PRODUCT_COLORWAY_LENGTH ? PRODUCT_COLORWAY_LENGTH_ERROR : undefined;

function stockSkuToken(value:string){return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-+|-+$/g,'');}

/** Only new, complete variant rows receive a generated SKU. Preserve existing values, and avoid truncated color token collisions. */
export function assignMissingProductVariantSkus(baseSku:string,variants:ProductVariant[]):ProductVariant[]{
  const used=new Set(variants.map(row=>row.sku?.trim().toUpperCase()).filter(Boolean));
  let changed=false;
  const next=variants.map((row,index)=>{
    if(row.sku?.trim()||!normalizeProductVariantSize(row.size)||getProductColorwayError(row.color))return row;
    const tokens=[row.color?stockSkuToken(row.color).slice(0,6):'',row.size?stockSkuToken(row.size).slice(0,6):''].filter(Boolean);
    const base=`${stockSkuToken(baseSku)}-${tokens.length?tokens.join('-'):`V${index+1}`}`;
    let candidate=base.slice(0,100),suffix=2;
    while(used.has(candidate.toUpperCase())){const tail=`-${suffix++}`;candidate=base.slice(0,100-tail.length)+tail;}
    used.add(candidate.toUpperCase());changed=true;return {...row,sku:candidate};
  });
  return changed?next:variants;
}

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
    if (!size || getProductColorwayError(variant.color) || !Number.isInteger(variant.stock) || variant.stock < 0) {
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
