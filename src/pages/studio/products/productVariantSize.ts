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

export function hasDuplicateProductVariants(
  variants: ReadonlyArray<{ size?: string | null; color?: string | null }>,
): boolean {
  const seen = new Set<string>();
  for (const variant of variants) {
    const size = normalizeProductVariantSize(variant.size);
    if (!size) continue; // Unsupported or missing sizes have their own publish errors.
    const color = (variant.color ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const key = JSON.stringify([size, color]);
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}
