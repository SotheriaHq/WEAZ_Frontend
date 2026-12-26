import { PRODUCT_COLORWAY_LENGTH_ERROR } from './productVariantSize';


export const MIN_PRODUCT_MEDIA = 4;
export const MAX_PRODUCT_MEDIA = 6;
export const MIN_PRODUCT_VARIANTS = 5;

const VALID_AUDIENCES = new Set(['MALE', 'FEMALE', 'EVERYBODY']);

export type ProductPublishField =
  | 'media'
  | 'cover'
  | 'title'
  | 'taxonomyCategoryId'
  | 'categoryTypeId'
  | 'gender'
  | 'styleDetails'
  | 'tags'
  | 'description'
  | 'price'
  | 'variants'
  | 'stock';

export const PRODUCT_PUBLISH_FIELD_STEP: Record<ProductPublishField, 1 | 2> = {
  media: 1,
  cover: 1,
  title: 1,
  taxonomyCategoryId: 1,
  categoryTypeId: 1,
  gender: 1,
  styleDetails: 1,
  tags: 1,
  description: 1,
  price: 2,
  variants: 2,
  stock: 2,
};

export const PRODUCT_PUBLISH_FIELD_LABEL: Record<ProductPublishField, string> = {
  media: 'Product images',
  cover: 'Cover image',
  title: 'Product title',
  taxonomyCategoryId: 'What is it?',
  categoryTypeId: 'Garment type',
  gender: 'Who is it for?',
  styleDetails: 'Style details',
  tags: 'Hashtags',
  description: 'Description',
  price: 'Price',
  variants: 'Size variants',
  stock: 'Inventory',
};

export const PRODUCT_PUBLISH_FIELD_ANCHOR: Record<ProductPublishField, string> = {
  media: 'product-media-section',
  cover: 'product-media-section',
  title: 'product-title-field',
  taxonomyCategoryId: 'product-category-section',
  categoryTypeId: 'product-category-section',
  gender: 'product-category-section',
  styleDetails: 'product-style-details-field',
  tags: 'product-hashtags-field',
  description: 'product-description-field',
  price: 'product-pricing-section',
  variants: 'product-variants-section',
  stock: 'product-inventory-section',
};

export interface ProductPublishInput {
  title: string;
  description: string;
  taxonomyCategoryId: string;
  categoryTypeId: string;
  gender: string;
  tags: string[];
  price: number;
  minVariantPrice?: number;
  variantCount: number;
  hasDuplicateVariants?: boolean;
  hasInvalidVariants?: boolean;
  hasInvalidColorways?: boolean;
  mediaCount: number;
  hasCover: boolean;
  missingMediaSlots?: string[];
  styleDetailCount: number;
  trackInventory: boolean;
  stock: number;
  customOrderEnabled: boolean;
}

export type ProductPublishErrors = Partial<Record<ProductPublishField, string>>;

export function resolveProductInventoryStock(baseStock: number, variantCount: number, totalVariantStock: number): number {
  return variantCount > 0 ? totalVariantStock : baseStock;
}

export function validateProductForPublish(
  input: ProductPublishInput,
): ProductPublishErrors {
  const errors: ProductPublishErrors = {};

  if (!input.title.trim()) {
    errors.title = 'Give this product a title.';
  }

  if (!input.description.trim()) {
    errors.description =
      'Describe the product — buyers see this on the product page.';
  }

  if (!input.taxonomyCategoryId.trim()) {
    errors.taxonomyCategoryId = 'Choose what this item is.';
  }

  if (!input.categoryTypeId.trim()) {
    errors.categoryTypeId = 'Choose a garment type.';
  }

  if (!VALID_AUDIENCES.has(String(input.gender ?? '').toUpperCase())) {
    errors.gender = 'Choose who this item is for.';
  }

  if (input.styleDetailCount <= 0) {
    errors.styleDetails = 'Add at least one style detail.';
  }

  if (input.tags.filter((tag) => tag.trim().length > 0).length === 0) {
    errors.tags = 'Add at least one hashtag.';
  }

  if (input.mediaCount < MIN_PRODUCT_MEDIA) {
    errors.media = `Upload at least ${MIN_PRODUCT_MEDIA} images: front, left, right, and back.`;
  } else if (input.mediaCount > MAX_PRODUCT_MEDIA) {
    errors.media = `You can upload up to ${MAX_PRODUCT_MEDIA} images.`;
  } else if (input.missingMediaSlots?.length) {
    errors.media = `Add ${input.missingMediaSlots.join(', ')} before submitting.`;
  }

  if (!input.hasCover && input.mediaCount > 0) {
    errors.cover = 'Pick one image as the cover.';
  }

  const effectivePrice = input.price > 0 ? input.price : (input.minVariantPrice ?? 0);
  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
    errors.price = 'Set a price above 0.';
  }

  if (input.hasInvalidColorways) {
    errors.variants = PRODUCT_COLORWAY_LENGTH_ERROR;
  } else if (input.hasDuplicateVariants) {
    errors.variants = 'Two variants share the same size and colour — remove one.';
  } else if (input.variantCount < MIN_PRODUCT_VARIANTS) {
    const remaining = MIN_PRODUCT_VARIANTS - input.variantCount;
    errors.variants = `Add ${remaining} more size ${
      remaining === 1 ? 'variant' : 'variants'
    } (${MIN_PRODUCT_VARIANTS} minimum).`;
  }

  if (!errors.variants && input.hasInvalidVariants) {
    errors.variants = 'Complete or remove unfinished size variants; use supported sizes and whole-number stock of 0 or greater.';
  }

  if (input.trackInventory) {
    if (!Number.isFinite(input.stock) || input.stock < 0) {
      errors.stock = 'Stock must be 0 or greater.';
    } else if (input.stock <= 0 && !input.customOrderEnabled) {
      errors.stock =
        'Add stock, or turn on custom orders so buyers can still order this.';
    }
  }

  return errors;
}

export function fieldsForStep(
  errors: ProductPublishErrors,
  step: 1 | 2,
): ProductPublishField[] {
  return (Object.keys(PRODUCT_PUBLISH_FIELD_STEP) as ProductPublishField[]).filter(
    (field) => PRODUCT_PUBLISH_FIELD_STEP[field] === step && Boolean(errors[field]),
  );
}

export function firstIncompleteStep(errors: ProductPublishErrors): 1 | 2 | null {
  if (fieldsForStep(errors, 1).length > 0) return 1;
  if (fieldsForStep(errors, 2).length > 0) return 2;
  return null;
}
