import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './httpClient';
import { addProductsToCollection, removeProductsFromCollection, reorderCollectionProducts, StoreCollectionMembershipUnconfirmed } from './storeCollections';

vi.mock('./httpClient', () => ({ apiClient: { post: vi.fn(), patch: vi.fn() } }));
const mocked = vi.mocked(apiClient);

describe('store collection member mutation acknowledgement', () => {
  beforeEach(() => vi.clearAllMocks());
  it('accepts only an explicit successful API result', async () => {
    mocked.post.mockResolvedValueOnce({data:{statusCode:201,data:{success:true}}});
    await expect(addProductsToCollection('draft',['a'])).resolves.toEqual({success:true});
    expect(mocked.post).toHaveBeenCalledExactlyOnceWith('/store-collections/draft/add-products',{productIds:['a']});
    mocked.post.mockResolvedValueOnce({data:{statusCode:201,data:{success:false}}});
    await expect(removeProductsFromCollection('draft',['a'])).rejects.toBeInstanceOf(StoreCollectionMembershipUnconfirmed);
    mocked.patch.mockResolvedValueOnce({data:{statusCode:200,data:{}}});
    await expect(reorderCollectionProducts('draft',[{productId:'a',orderIndex:0}])).rejects.toBeInstanceOf(StoreCollectionMembershipUnconfirmed);
  });
  it('passes the existing preserveClassification flag only for deliberate manual metadata', async () => {
    mocked.post.mockResolvedValue({data:{statusCode:201,data:{success:true}}});
    await addProductsToCollection('draft',['a'],true);
    await removeProductsFromCollection('draft',['b'],true);
    expect(mocked.post.mock.calls).toEqual([
      ['/store-collections/draft/add-products',{productIds:['a'],preserveClassification:true}],
      ['/store-collections/draft/remove-products',{productIds:['b'],preserveClassification:true}],
    ]);
  });
  it('preserves the exact authoritative capacity rejection', async () => {
    const error = {response:{status:409,data:{message:{code:'COLLECTION_MAX_MEMBERSHIP'}}}};
    mocked.post.mockRejectedValueOnce(error);
    await expect(addProductsToCollection('draft',['a'])).rejects.toBe(error);
  });
});
