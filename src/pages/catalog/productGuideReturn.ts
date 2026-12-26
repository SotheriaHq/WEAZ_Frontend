import type { ProductDto, ProductVariant } from '@/api/ProductApi';

type ReturnIdentity = { locationKey: string; productId: string; viewer: string | null; scope: number };
type Selection = { size: string; color: string; variantId?: string; mediaId?: string; detailsExpanded?: boolean };
export type ProductGuideReturn = ReturnIdentity & Selection & { nonce: number; savedAt: number };
let previous: ProductGuideReturn | null = null;
let nonce = 0;
const MAX_AGE = 30 * 60 * 1000;

export function rememberProductGuideReturn(identity: ReturnIdentity, selection: Selection) {
  previous = { ...identity, ...selection, nonce: ++nonce, savedAt: Date.now() };
}

// Only the exact original history entry and viewer security scope can restore.
export function peekProductGuideReturn(identity: ReturnIdentity): ProductGuideReturn | null {
  const saved = previous;
  if (!saved || Date.now() - saved.savedAt > MAX_AGE ||
      saved.locationKey !== identity.locationKey || saved.productId !== identity.productId ||
      saved.viewer !== identity.viewer || saved.scope !== identity.scope) return null;
  return saved;
}

export function consumeProductGuideReturn(saved: ProductGuideReturn) {
  if (previous?.nonce === saved.nonce) previous = null;
}

const exactVariant = (variant: ProductVariant, selection: Selection) =>
  (variant.size ?? '') === selection.size && (variant.color ?? '') === selection.color &&
  (!selection.variantId || variant.id === selection.variantId);

export function validateProductGuideReturn(product: ProductDto, selection: Selection) {
  const variants = product.variants ?? [];
  const matched = variants.find(variant => exactVariant(variant, selection));
  return {
    size: matched || !variants.length ? selection.size : '',
    color: matched || !variants.length ? selection.color : '',
    needsReview: (variants.length > 0 || Boolean(selection.size || selection.color || selection.variantId)) && (!matched || Number(matched.stock) <= 0),
  };
}

export function isGuideSelectionAvailable(variants: ProductVariant[], size: string, color: string) {
  return variants.some(variant => (variant.size ?? '') === size &&
    (variant.color ?? '') === color && Number(variant.stock) > 0);
}

export function stableProductMediaId(media?: { id?: string; fileUploadId?: string | null }): string | undefined {
  if (media?.fileUploadId) return media.fileUploadId;
  return media?.id && !/^img-\d+$/.test(media.id) ? media.id : undefined;
}
