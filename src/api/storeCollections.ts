import { apiClient } from './httpClient';
import { unwrapApiResponse } from '../types/auth';
import { env } from '../config/env';

export type CollectionVisibility = 'PUBLIC' | 'PRIVATE';
export type CollectionType = 'MALE' | 'FEMALE' | 'EVERYBODY';

export interface InitializeStoreCollectionPayload {
  mode: 'existing' | 'new-individual' | 'new-template' | 'bulk';
  title?: string;
  description?: string;
  visibility?: CollectionVisibility;
  categoryId?: string;
  subCategoryId?: string;
  categoryTypeId?: string;
  type?: CollectionType;
  tags?: string[];
  isAvailableInStore?: boolean;
}

export interface InitializeStoreCollectionResponse {
  sessionId: string;
  expiresAt?: string;
}

const unwrap = <T>(payload: unknown): T => {
  let data: unknown = payload;
  if (data && typeof data === 'object' && 'data' in (data as Record<string, unknown>)) {
    data = (data as Record<string, unknown>).data;
  }
  if (data && typeof data === 'object' && 'data' in (data as Record<string, unknown>)) {
    data = (data as Record<string, unknown>).data;
  }
  return unwrapApiResponse<T>(data as any);
};

export async function initializeStoreCollection(
  payload: InitializeStoreCollectionPayload
): Promise<InitializeStoreCollectionResponse> {
  const res = await apiClient.post('/store-collections/initialize', payload);
  const data = unwrap<Record<string, unknown>>(res.data);
  const sessionId =
    (data?.sessionId as string | undefined) ||
    (data?.collectionId as string | undefined) ||
    (data?.id as string | undefined);
  if (!sessionId) {
    throw new Error('Missing collection session id from initialize response.');
  }
  return {
    sessionId,
    expiresAt: typeof data?.expiresAt === 'string' ? (data.expiresAt as string) : undefined,
  };
}

export class StoreCollectionMembershipUnconfirmed extends Error {
  constructor() {
    super('Collection products could not be confirmed. Keep this editor open and retry saving.');
    this.name = 'StoreCollectionMembershipUnconfirmed';
  }
}

function requireMembershipSuccess(payload: unknown): { success: true } {
  const result = unwrap<{ success?: boolean }>(payload);
  if (result?.success !== true) throw new StoreCollectionMembershipUnconfirmed();
  return { success: true };
}

export async function addProductsToCollection(collectionId: string, productIds: string[], preserveClassification = false) {
  const res = await apiClient.post(`/store-collections/${collectionId}/add-products`, { productIds, ...(preserveClassification ? { preserveClassification: true } : {}) });
  return requireMembershipSuccess(res.data);
}

export async function removeProductsFromCollection(collectionId: string, productIds: string[], preserveClassification = false) {
  const res = await apiClient.post(`/store-collections/${collectionId}/remove-products`, { productIds, ...(preserveClassification ? { preserveClassification: true } : {}) });
  return requireMembershipSuccess(res.data);
}

export async function reorderCollectionProducts(
  collectionId: string,
  items: Array<{ productId: string; orderIndex: number }>
) {
  const res = await apiClient.patch(`/store-collections/${collectionId}/reorder-products`, { items });
  return requireMembershipSuccess(res.data);
}

export async function finalizeStoreCollection(
  collectionId: string,
  payload: {
    action: 'publish' | 'draft';
    collectionMetadata: {
      title?: string;
      description?: string;
      visibility?: CollectionVisibility;
      type?: CollectionType;
      categoryId?: string;
      subCategoryId?: string;
      categoryTypeId?: string;
      tags?: string[];
      filterValueIds?: string[];
      isAvailableInStore?: boolean;
    };
  }
) {
  const res = await apiClient.post(`/store-collections/${collectionId}/finalize`, payload);
  return unwrap<Record<string, unknown>>(res.data);
}

const buildStoreCollectionUrl = (path: string): string => {
  try {
    return new URL(path, env.apiBaseUrl).toString();
  } catch {
    return `${env.apiBaseUrl}${path}`;
  }
};

export async function abandonStoreCollection(
  collectionId: string,
  options?: { permanent?: boolean; keepalive?: boolean },
) {
  if (!collectionId) return;

  const shouldPermanentlyDelete = options?.permanent === true;
  const shouldUseKeepalive = options?.keepalive === true;

  if (shouldUseKeepalive && typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      void fetch(buildStoreCollectionUrl(`/store-collections/${collectionId}`), {
        method: 'DELETE',
        credentials: 'include',
        keepalive: true,
      });
      if (shouldPermanentlyDelete) {
        void fetch(buildStoreCollectionUrl(`/store-collections/${collectionId}/permanent`), {
          method: 'DELETE',
          credentials: 'include',
          keepalive: true,
        });
      }
      return;
    } catch {
      // Fall through to axios call when keepalive fetch fails.
    }
  }

  await apiClient.delete(`/store-collections/${collectionId}`);
  if (shouldPermanentlyDelete) {
    await apiClient.delete(`/store-collections/${collectionId}/permanent`);
  }
}
