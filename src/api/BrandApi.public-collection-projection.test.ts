import { beforeEach, describe, expect, it, vi } from 'vitest';
import { brandApi } from './BrandApi';
import { apiClient } from './httpClient';

vi.mock('./httpClient', () => ({apiClient:{get:vi.fn(),post:vi.fn(),patch:vi.fn(),delete:vi.fn()}}));
const client=vi.mocked(apiClient);
const item=(id:string,title:string)=>({id,title,visibility:'PUBLIC',medias:[]});
describe('public Store collection projection',()=>{
  beforeEach(()=>vi.clearAllMocks());
  it('does not reuse the owner collection list for the public storefront even with identical owner/filter',async()=>{
    client.get.mockResolvedValueOnce({data:{data:{items:[item('private-1','Owner-only unpublished item')]}}})
      .mockResolvedValueOnce({data:{data:{items:[item('public-1','Published collection')]}}});
    const ownerOpts={scope:'store' as const,visibility:'public' as const};
    const owner=await brandApi.getCollections('projection-owner-a',ownerOpts);
    const publicList=await brandApi.getCollections('projection-owner-a',{...ownerOpts,publicView:true});
    expect(owner.map(row=>row.id)).toEqual(['private-1']);
    expect(publicList.map(row=>row.id)).toEqual(['public-1']);
    expect(client.get.mock.calls[0][0]).not.toContain('view=public');
    expect(client.get.mock.calls[1][0]).toContain('view=public');
    expect((await brandApi.getCollections('projection-owner-a',{...ownerOpts,publicView:true})).map(row=>row.id)).toEqual(['public-1']);
    expect(client.get).toHaveBeenCalledTimes(2);
  });
  it('separates public detail from owner detail and preserves normal owner request',async()=>{
    client.get.mockResolvedValueOnce({data:{data:{id:'projection-detail-b',products:[{id:'owner-hidden'}]}}})
      .mockResolvedValueOnce({data:{data:{id:'projection-detail-b',products:[{id:'published'}]}}});
    const owner=await brandApi.getCollectionDetail('projection-detail-b',{scope:'store'});
    const publicDetail=await brandApi.getCollectionDetail('projection-detail-b',{scope:'store',publicView:true});
    expect(owner.products).toEqual([{id:'owner-hidden'}]);
    expect(publicDetail.products).toEqual([{id:'published'}]);
    expect(client.get).toHaveBeenNthCalledWith(1,'/store-collections/projection-detail-b',undefined);
    expect(client.get).toHaveBeenNthCalledWith(2,'/store-collections/projection-detail-b',{params:{view:'public'}});
    expect((await brandApi.getCollectionDetail('projection-detail-b',{scope:'store',publicView:true})).products).toEqual([{id:'published'}]);
    expect(client.get).toHaveBeenCalledTimes(2);
  });
  it('does not fall back to owner detail when server refuses public data',async()=>{
    client.get.mockResolvedValueOnce({data:{data:{id:'projection-detail-c',products:[{id:'owner-hidden'}]}}})
      .mockRejectedValueOnce({response:{status:404}});
    await brandApi.getCollectionDetail('projection-detail-c',{scope:'store'});
    await expect(brandApi.getCollectionDetail('projection-detail-c',{scope:'store',publicView:true})).rejects.toMatchObject({response:{status:404}});
  });
});
