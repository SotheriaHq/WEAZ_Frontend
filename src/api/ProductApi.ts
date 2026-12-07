import { apiClient } from "./httpClient";
import { createIdempotencyKey } from "./idempotency";
import { unwrapApiResponse } from "../types/auth";
import type { SizingMode } from '@/types/sizing';
import { filterV1GarmentCategories } from '@/utils/v1Taxonomy';
import { WEB_UPLOAD_POLICIES, assertValidUploadFile } from '@/utils/uploadValidation';
import { getNormalizedImageFile } from '@/api/UploadApi';
import {
  type MediaViewSlot,
  toBackendMediaViewSlot,
} from '@/utils/contentIntegrity';
import {
  getRequiredLegalAcceptances,
  LEGAL_CONTENT_PUBLISH_DOCUMENT_KEYS,
} from '@/api/LegalApi';

/**
 * Product create/update are heavy transactional writes (media validation,
 * taxonomy + filter checks, content submission). The global 15s axios default
 * in `config/env.ts` aborts them on mobile connections, which silently strands
 * a listing as a DRAFT — match the media-upload override instead.
 */
const PRODUCT_WRITE_TIMEOUT_MS = 90_000;

// =====================
// Types
// =====================

export interface ProductVariant {
  id?: string;
  size?: string;
  color?: string;
  colorHex?: string;
  sku?: string;
  price?: number;
  stock: number;
  lowStock?: boolean;
  /**
   * UI-only stable identity for the color group in the editor. Lets two
   * as-yet-unnamed colors stay separate cards (grouping otherwise collapses by
   * color string). Never sent to the backend — `buildStoreProductPayload`
   * only forwards size/color/colorHex/sku/price/stock.
   */
  colorGroupId?: string;
}

export interface ProductMediaSlotInput {
  fileUploadId: string;
  viewSlot: MediaViewSlot;
  orderIndex?: number;
}

function buildStoreProductPayload(data: Partial<ProductCreateDto>) {
  const payload: any = {};
  if (data.expectedStockVersion !== undefined) payload.expectedStockVersion = data.expectedStockVersion;

  // Backend expects: collectionId, name, subCategoryId/categoryTypeId, price, salePrice, sizes, sizeStock, colors, images, thumbnail,
  // totalStock, lowStockThreshold, tags, gender, isActive, isFeatured

  if (data.title !== undefined) payload.name = data.title;
  if (data.description !== undefined) payload.description = data.description;
  if (data.currency !== undefined) payload.currency = data.currency;
  if (data.collectionId !== undefined) payload.collectionId = data.collectionId;
  if ((data as any).categoryId !== undefined) payload.categoryId = (data as any).categoryId;
  if (data.subCategoryId !== undefined) {
    payload.subCategoryId = data.subCategoryId;
    payload.categoryTypeId = data.subCategoryId;
  } else if (data.categoryTypeId !== undefined) {
    payload.subCategoryId = data.categoryTypeId;
    payload.categoryTypeId = data.categoryTypeId;
  }
  if (data.price !== undefined) payload.price = data.price;

  // Frontend uses compareAtPrice+onSale; backend uses salePrice.
  // Use compareAtPrice as salePrice when supplied (best-effort compatibility).
  if (data.compareAtPrice !== undefined)
    payload.salePrice = data.compareAtPrice;

  if (Array.isArray(data.tags)) payload.tags = data.tags;
  if (data.gender !== undefined) payload.gender = data.gender;
  if (Array.isArray(data.filterValueIds)) {
    payload.filterValueIds = data.filterValueIds;
  }

  // Extra metadata fields now supported by backend
  if (data.sku !== undefined) payload.sku = data.sku;
  if (data.weight !== undefined) payload.weight = data.weight;
  if (data.weightUnit !== undefined) payload.weightUnit = data.weightUnit;
  if (data.materials !== undefined) payload.materials = data.materials;
  if (data.careInstructions !== undefined)
    payload.careInstructions = data.careInstructions;
  if (data.costPerItem !== undefined) payload.costPerItem = data.costPerItem;
  if (data.returnsEligible !== undefined)
    payload.returnsEligible = data.returnsEligible;
  if (data.trackInventory !== undefined)
    payload.trackInventory = data.trackInventory;
  if (data.allowBackorders !== undefined)
    payload.allowBackorders = data.allowBackorders;
  if (data.standardCheckoutEnabled !== undefined)
    payload.standardCheckoutEnabled = data.standardCheckoutEnabled;
  const nextCustomOrderEnabled =
    data.customOrderEnabled !== undefined
      ? data.customOrderEnabled
      : data.customAvailable;
  if (nextCustomOrderEnabled !== undefined)
    payload.customOrderEnabled = nextCustomOrderEnabled;
  if (data.isPhysicalProduct !== undefined)
    payload.isPhysicalProduct = data.isPhysicalProduct;
  if (data.customsRegion !== undefined)
    payload.customsRegion = data.customsRegion;
  if (data.metaTitle !== undefined) payload.metaTitle = data.metaTitle;
  if (data.metaDescription !== undefined)
    payload.metaDescription = data.metaDescription;
  if ((data as any).publishAt !== undefined)
    payload.publishAt = (data as any).publishAt;

  if (data.sizingMode !== undefined) payload.sizingMode = data.sizingMode;
  if (data.rtwSizeSystem !== undefined)
    payload.rtwSizeSystem = data.rtwSizeSystem;
  if (data.rtwSizeType !== undefined) payload.rtwSizeType = data.rtwSizeType;
  if (data.customGender !== undefined) payload.customGender = data.customGender;
  if (Array.isArray(data.customMeasurementKeys)) {
    payload.customMeasurementKeys = data.customMeasurementKeys;
  }
  // Variants mapping (store schema uses arrays + sizeStock map)
  if (Array.isArray(data.variants) && data.variants.length > 0) {
    payload.variants = data.variants.map((v) => ({
      size: v.size,
      color: v.color,
      colorHex: v.colorHex,
      sku: v.sku,
      price: v.price,
      stock: v.stock,
    }));

    const sizeSet = new Set<string>();
    const colorSet = new Set<string>();
    const sizeStock: Record<string, number> = {};
    const colorHexCodes: Record<string, string> = {};
    let totalStock = 0;

    for (const v of data.variants) {
      if (v.size) {
        const s = String(v.size).trim();
        if (s) {
          sizeSet.add(s);
          sizeStock[s] = (sizeStock[s] ?? 0) + (Number(v.stock) || 0);
        }
      }
      if (v.color) {
        const c = String(v.color).trim();
        if (c) {
          colorSet.add(c);
          if (v.colorHex) {
            const hex = String(v.colorHex).trim();
            if (hex) colorHexCodes[c] = hex;
          }
        }
      }
      totalStock += Number(v.stock) || 0;
    }

    payload.sizes = Array.from(sizeSet);
    payload.colors = Array.from(colorSet);
    payload.sizeStock = sizeStock;
    payload.totalStock = totalStock;
    if (Object.keys(colorHexCodes).length > 0) {
      payload.colorHexCodes = colorHexCodes;
    }
  } else {
    // No variants: best-effort stock mapping
    if (data.stock !== undefined) payload.totalStock = data.stock;
  }

  if (data.lowStockThreshold !== undefined)
    payload.lowStockThreshold = data.lowStockThreshold;

  // Keep any images/thumbnail if caller provided them (edit mode)
  if ((data as any).images !== undefined) payload.images = (data as any).images;
  if ((data as any).thumbnail !== undefined)
    payload.thumbnail = (data as any).thumbnail;
  if (Array.isArray((data as any).media)) {
    payload.media = (data as any).media
      .map((entry: Partial<ProductMediaSlotInput>, index: number) => {
        const fileUploadId = String(entry.fileUploadId ?? '').trim();
        if (!fileUploadId) return null;
        return {
          fileUploadId,
          viewSlot: toBackendMediaViewSlot(entry.viewSlot, index),
          orderIndex:
            typeof entry.orderIndex === 'number' ? entry.orderIndex : index,
        };
      })
      .filter(Boolean);
  }

  // Status mapping
  if (data.status !== undefined) payload.isActive = data.status === "ACTIVE";

  return payload;
}

export interface ProductCreateDto {
  expectedStockVersion?: string;
  title: string;
  description?: string;
  collectionId?: string;
  categoryId?: string;
  subCategoryId?: string;
  /** @deprecated Use subCategoryId */
  categoryTypeId?: string;
  gender?: "MALE" | "FEMALE" | "EVERYBODY";
  tags?: string[];
  filterValueIds?: string[];
  price: number;
  compareAtPrice?: number;
  costPerItem?: number;
  currency?: string;
  sku?: string;
  weight?: number;
  weightUnit?: "kg" | "lb";
  materials?: string;
  careInstructions?: string;
  returnsEligible?: boolean;
  sustainabilityClaim?: boolean;
  trackInventory?: boolean;
  allowBackorders?: boolean;
  stock?: number;
  lowStockThreshold?: number;
  status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  mediaIds?: string[];
  media?: ProductMediaSlotInput[];
  variants?: ProductVariant[];
  isPhysicalProduct?: boolean;
  customsRegion?: string;
  metaTitle?: string;
  metaDescription?: string;
  publishAt?: string;
  isActive?: boolean;
  sizingMode?: SizingMode;
  rtwSizeSystem?: string;
  rtwSizeType?: "PREDEFINED" | "FREEFORM" | "MIXED";
  customGender?: "MEN" | "WOMEN" | "UNISEX";
  customMeasurementKeys?: string[];
  customAvailable?: boolean;
  customOrderEnabled?: boolean;
  standardCheckoutEnabled?: boolean;
}

export interface ProductDto {
  stockVersion?: string;
  id: string;
  title: string;
  name?: string; // Alias for title
  description?: string;
  collectionId?: string;
  collectionIds?: string[];
  categoryId?: string;
  subCategoryId?: string;
  /** @deprecated Use subCategoryId */
  categoryTypeId?: string;
  gender?: "MALE" | "FEMALE" | "EVERYBODY";
  tags?: string[];
  filterValueIds?: string[];
  filterSelection?: Record<string, string[]>;
  filters?: Array<{
    dimensionId: string;
    dimensionSlug: string;
    dimensionName: string;
    valueId: string;
    valueSlug: string;
    valueName: string;
  }>;
  price: number;
  compareAtPrice?: number;
  costPerItem?: number;
  currency: string;
  sku?: string;
  weight?: number;
  weightUnit?: "kg" | "lb";
  materials?: string;
  careInstructions?: string;
  returnsEligible?: boolean;
  sustainabilityClaim?: boolean;
  trackInventory?: boolean;
  allowBackorders?: boolean;
  stock?: number;
  totalStock?: number;
  lowStockThreshold?: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  publicationStatus?: string | null;
  reviewMode?: string | null;
  submissionId?: string | null;
  metaTitle?: string;
  metaDescription?: string;
  publishAt?: string;
  images?: string[];
  thumbnail?: string;
  colorImages?: Record<string, string>;
  colorHexCodes?: Record<string, string>;
  mediaIds?: string[];
  media?: Array<{
    id: string;
    fileUploadId?: string | null;
    url: string;
    type: string;
    isPrimary?: boolean;
    viewSlot?: MediaViewSlot | string | null;
    reviewStatus?: string | null;
  }>;
  variants?: ProductVariant[];
  sizes?: string[];
  sizingMode?: SizingMode;
  rtwSizeSystem?: string;
  rtwSizeType?: "PREDEFINED" | "FREEFORM" | "MIXED";
  customGender?: "MEN" | "WOMEN" | "UNISEX";
  customMeasurementKeys?: string[];
  customAvailable?: boolean;
  customOrderEnabled?: boolean;
  standardCheckoutEnabled?: boolean;
  customOrderOutOfStockTriggeredAt?: string | null;
  customOrderOutOfStockReminderSentAt?: string | null;
  customOrderOutOfStockDiscontinueAt?: string | null;
  isCustomOrderOnly?: boolean;
  canBagWhenOutOfStock?: boolean;
  isPhysicalProduct?: boolean;
  customsRegion?: string;
  isFeatured?: boolean;
  isOutOfStock?: boolean;
  isLowStock?: boolean;
  viewsCount?: number;
  threadsCount?: number;
  effectivePrice?: number;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  archivedAt?: string | null;
  archiveExpiresAt?: string | null;
  brandId?: string;
  brand?: {
    id: string;
    name: string;
    currency?: string;
  };
  category?: {
    id: string;
    name: string;
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  parentId?: string | null;
  children?: Category[];
}

export interface ProductListResponse {
  items: ProductDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface BulkDeleteProductsResponse {
  requestedCount: number;
  deletedCount: number;
  failedCount: number;
  successIds: string[];
  failures: Array<{ productId: string; message: string }>;
  message: string;
}

export interface BulkArchiveProductsResponse {
  requestedCount: number;
  archivedCount: number;
  failedCount: number;
  successIds: string[];
  failures: Array<{ productId: string; message: string }>;
  message: string;
}

export interface BulkUnpublishProductsResponse {
  requestedCount: number;
  unpublishedCount: number;
  failedCount: number;
  successIds: string[];
  failures: Array<{ productId: string; message: string }>;
  message: string;
}

export const normalizeProductDto = (raw: ProductDto | null | undefined): ProductDto | null => {
  if (!raw) return null;
  const title = String((raw as any).title ?? raw.name ?? 'Product');
  const name = String(raw.name ?? title);
  return {
    ...raw,
    title,
    name,
  };
};

// =====================
// Product API
// =====================

export const productApi = {
  /**
   * Get a single product by ID
   */
  async getProduct(
    productId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ProductDto | null> {
    try {
      const response = await apiClient.get<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}`, {
        params: options?.includeDeleted ? { includeDeleted: true } : undefined,
      });
      return normalizeProductDto(
        response.data?.data ?? (response.data as unknown as ProductDto) ?? null,
      );
    } catch (error) {
      console.error("Failed to fetch product", error);
      throw error;
    }
  },

  /**
   * Create a new product
   */
  async createProduct(data: ProductCreateDto): Promise<ProductDto> {
    try {
      const payload = buildStoreProductPayload(data);
      const response = await apiClient.post<{
        status: string;
        data: ProductDto;
      }>("/products", payload, {
        headers: { "Idempotency-Key": createIdempotencyKey() },
        // The global 15s default is too tight for this write on mobile data —
        // a timeout here strands a half-created listing. See updateProduct.
        timeout: PRODUCT_WRITE_TIMEOUT_MS,
      });
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to create product", error);
      throw error;
    }
  },

  /**
   * Update an existing product
   */
  async updateProduct(
    productId: string,
    data: Partial<ProductCreateDto>,
  ): Promise<ProductDto> {
    try {
      const payload = buildStoreProductPayload(data);
      const response = await apiClient.patch<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}`, payload, {
        // This is the go-live finalize call: the server validates structured
        // media, taxonomy and filters, then opens a content submission — all
        // in one transaction. On mobile data it regularly runs past the global
        // 15s axios default, and an aborted request leaves the product sitting
        // in DRAFT instead of IN_REVIEW.
        timeout: PRODUCT_WRITE_TIMEOUT_MS,
      });
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to update product", error);
      throw error;
    }
  },

  /**
   * Delete a product
   */
  async deleteProduct(productId: string): Promise<void> {
    try {
      await apiClient.delete(`/products/${productId}`);
    } catch (error) {
      console.error("Failed to delete product", error);
      throw error;
    }
  },

  /**
   * Bulk delete products (soft delete)
   */
  async bulkDeleteProducts(
    productIds: string[],
    options?: { cancelPendingOrders?: boolean },
  ): Promise<BulkDeleteProductsResponse> {
    try {
      const response = await apiClient.post(`/products/bulk/delete`, {
        productIds,
        cancelPendingOrders: options?.cancelPendingOrders === true,
      });
      return unwrapApiResponse<BulkDeleteProductsResponse>(response.data);
    } catch (error) {
      console.error("Failed to bulk delete products", error);
      throw error;
    }
  },

  /**
   * Bulk archive products
   */
  async bulkArchiveProducts(
    productIds: string[],
  ): Promise<BulkArchiveProductsResponse> {
    try {
      const response = await apiClient.post(`/products/bulk/archive`, {
        productIds,
      });
      return unwrapApiResponse<BulkArchiveProductsResponse>(response.data);
    } catch (error) {
      console.error("Failed to bulk archive products", error);
      throw error;
    }
  },

  /**
   * Bulk unpublish products
   */
  async bulkUnpublishProducts(
    productIds: string[],
  ): Promise<BulkUnpublishProductsResponse> {
    try {
      const response = await apiClient.post(`/products/bulk/unpublish`, {
        productIds,
      });
      return unwrapApiResponse<BulkUnpublishProductsResponse>(response.data);
    } catch (error) {
      console.error("Failed to bulk unpublish products", error);
      throw error;
    }
  },

  /**
   * Permanently delete a product (hard delete)
   */
  async permanentlyDeleteProduct(productId: string): Promise<void> {
    try {
      await apiClient.delete(`/products/${productId}/permanent`);
    } catch (error) {
      console.error("Failed to permanently delete product", error);
      throw error;
    }
  },

  /**
   * Restore a soft-deleted product
   */
  async restoreProduct(productId: string): Promise<ProductDto> {
    try {
      const response = await apiClient.post<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}/restore`);
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to restore product", error);
      throw error;
    }
  },

  /**
   * Get delete impact for a product
   * Returns info about active orders, carts, wishlists, etc.
   */
  async getDeleteImpact(productId: string): Promise<{
    productName: string;
    hasActiveOrders: boolean;
    activeOrdersCount: number;
    inCarts: number;
    inWishlists: number;
    totalViews: number;
    totalThreads: number;
    canDelete: boolean;
    mustArchiveReason?: string;
  }> {
    try {
      const response = await apiClient.get(
        `/products/${productId}/delete-impact`,
      );
      return unwrapApiResponse(response.data);
    } catch (error) {
      console.error("Failed to get delete impact", error);
      throw error;
    }
  },

  /**
   * Archive a product (sets archivedAt, 60-day auto-delete)
   */
  async archiveProduct(productId: string): Promise<ProductDto> {
    try {
      const response = await apiClient.post<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}/archive`);
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to archive product", error);
      throw error;
    }
  },

  /**
   * Unarchive/restore a product
   */
  async unarchiveProduct(productId: string): Promise<ProductDto> {
    const attempts: Array<{
      method: "post" | "patch";
      url: string;
    }> = [
      { method: "post", url: `/products/${productId}/unarchive` },
      { method: "post", url: `/store/products/${productId}/unarchive` },
      { method: "patch", url: `/products/${productId}/unarchive` },
      { method: "patch", url: `/store/products/${productId}/unarchive` },
    ];

    let lastError: unknown = new Error("Failed to unarchive product");

    for (const attempt of attempts) {
      try {
        const response =
          attempt.method === "post"
            ? await apiClient.post<{
                status: string;
                data: ProductDto;
              }>(attempt.url)
            : await apiClient.patch<{
                status: string;
                data: ProductDto;
              }>(attempt.url, {});

        return response.data?.data ?? (response.data as unknown as ProductDto);
      } catch (error: any) {
        lastError = error;
        const status = error?.response?.status;
        // Retry only for route/method mismatches across environments.
        if (status !== 404 && status !== 405) {
          console.error("Failed to unarchive product", error);
          throw error;
        }
      }
    }

    console.error("Failed to unarchive product", lastError);
    throw lastError;
  },

  /**
   * Duplicate a product
   */
  async duplicateProduct(productId: string): Promise<ProductDto> {
    try {
      const response = await apiClient.post<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}/duplicate`);
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to duplicate product", error);
      throw error;
    }
  },

  /**
   * Get products for a brand
   */
  async getBrandProducts(
    brandId: string,
    params?: {
      page?: number;
      limit?: number;
      sortBy?: string;
      status?: string;
      search?: string;
      collectionId?: string;
    },
  ): Promise<ProductListResponse> {
    try {
      const response = await apiClient.get<Partial<ProductListResponse>>(
        `/brands/${brandId}/products`,
        { params },
      );
      const payload = unwrapApiResponse<Partial<ProductListResponse>>(
        response.data,
      );
      const items = Array.isArray(payload?.items) ? payload.items : [];
      return {
        items,
        total: payload?.total ?? items.length,
        page: payload?.page ?? 1,
        limit: payload?.limit ?? 20,
        totalPages: payload?.totalPages ?? 1,
        hasNextPage: payload?.hasNextPage ?? false,
      };
    } catch (error) {
      console.error("Failed to fetch brand products", error);
      throw error;
    }
  },

  /**
   * Get product categories
   */
  async getCategories(): Promise<Category[]> {
    try {
      // Backend source of truth is collection categories; expose via /collections/categories.
      const response = await apiClient.get<Category[]>(
        "/collections/categories",
      );
      const categories = (
        (response.data as any)?.data ??
        (response.data as unknown as Category[]) ??
        []
      );
      return filterV1GarmentCategories(categories);
    } catch (error) {
      console.error("Failed to fetch categories", error);
      // Return default categories as fallback
      return [
        { id: "tshirts", name: "T-Shirts", slug: "tshirts" },
        { id: "hoodies", name: "Hoodies", slug: "hoodies" },
        { id: "dresses", name: "Dresses", slug: "dresses" },
        { id: "pants", name: "Pants", slug: "pants" },
      ];
    }
  },

  /**
   * Upload product media
   */
  async uploadProductMedia(
    productId: string,
    file: File,
    isPrimary = false,
    viewSlot?: MediaViewSlot | string | null,
  ): Promise<{ id: string; url: string; viewSlot?: string | null }> {
    try {
      /*
        iPad and iPhone cameras write HEIC.

        The server's POST_IMAGE policy accepts jpg/jpeg/png/webp/gif and nothing
        else, and the web policy mirrors it — so a photo straight off an iPad was
        rejected before it ever left the browser, and the product was created
        with no media. Designs never hit this because `CreateDesign` runs every
        file through `getNormalizedImageFile` first; product media simply never
        got the same treatment.

        Two cases, one fix. A file that declares itself HEIC fails validation on
        type. A file that is HEIC DATA carrying a .jpg name and an image/jpeg
        MIME — which is what iOS produces when sharing rather than picking —
        passes validation here and fails server-side instead. Normalising on any
        validation failure covers both: the transcode endpoint accepts HEIC,
        returns JPEG, and shrinks oversized photos on the way through, so it also
        rescues the 12MP shot that breaks the 8MB cap.
      */
      let uploadable = file;
      try {
        assertValidUploadFile(uploadable, WEB_UPLOAD_POLICIES.productMedia);
      } catch (validationError) {
        try {
          uploadable = await getNormalizedImageFile(file);
          // Re-validate: if the normalized JPEG still fails, that is a real
          // problem worth surfacing, and the ORIGINAL error is the useful one.
          assertValidUploadFile(uploadable, WEB_UPLOAD_POLICIES.productMedia);
        } catch {
          throw validationError;
        }
      }

      const formData = new FormData();
      formData.append("file", uploadable);
      formData.append("isPrimary", String(isPrimary));
      if (viewSlot) {
        formData.append("viewSlot", toBackendMediaViewSlot(viewSlot));
      }

      const response = await apiClient.post<{
        status: string;
        data: { id: string; url: string; viewSlot?: string | null };
      }>(`/products/${productId}/media`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        // Mobile browsers need longer than the global 15s for multi-MB photos.
        timeout: 90_000,
      });
      return (
        response.data?.data ??
        (response.data as unknown as { id: string; url: string; viewSlot?: string | null })
      );
    } catch (error) {
      console.error("Failed to upload product media", error);
      throw error;
    }
  },

  /**
   * Delete product media
   */
  async deleteProductMedia(productId: string, mediaId: string): Promise<void> {
    try {
      await apiClient.delete(`/products/${productId}/media/${mediaId}`);
    } catch (error) {
      console.error("Failed to delete product media", error);
      throw error;
    }
  },

  /**
   * Reorder product media
   */
  async reorderProductMedia(
    productId: string,
    mediaIds: string[],
  ): Promise<void> {
    try {
      await apiClient.patch(`/products/${productId}/media/reorder`, {
        mediaIds,
      });
    } catch (error) {
      console.error("Failed to reorder product media", error);
      throw error;
    }
  },

  /**
   * Set primary media for product
   */
  async setPrimaryMedia(productId: string, mediaId: string): Promise<void> {
    try {
      await apiClient.patch(`/products/${productId}/media/${mediaId}/primary`);
    } catch (error) {
      console.error("Failed to set primary media", error);
      throw error;
    }
  },

  async acknowledgeContentPolicy(): Promise<void> {
    try {
      const legalAcceptances = await getRequiredLegalAcceptances(
        LEGAL_CONTENT_PUBLISH_DOCUMENT_KEYS,
      );
      await apiClient.post("/store/content-policy/acknowledge", {
        legalAcceptances,
      });
    } catch (error) {
      console.error("Failed to acknowledge content policy", error);
      throw error;
    }
  },

  async submitProductForReview(productId: string): Promise<ProductDto> {
    try {
      const response = await apiClient.post<{
        status: string;
        data: ProductDto;
      }>(`/products/${productId}/submit`);
      return response.data?.data ?? (response.data as unknown as ProductDto);
    } catch (error) {
      console.error("Failed to submit product for review", error);
      throw error;
    }
  },
};

export default productApi;
