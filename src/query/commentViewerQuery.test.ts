import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
const f=vi.hoisted(()=>({id:'a:session:1:User',scope:1,list:vi.fn()}));
vi.mock('@/api/httpClient', async (load) => ({
  ...(await load<typeof import('@/api/httpClient')>()),
  getApiSecurityIdentity:()=>f.id,getApiSessionScope:()=>f.scope,
}));
vi.mock('@/api/CommentsApi',()=>({CommentsApi:{listUnifiedForCollection:f.list}}));
import { fetchUnifiedCollectionCommentsQuery } from './queries';

describe('viewer scoped comments query',()=>{
  it('loads a new result for a new account even with a warm identical page and keeps session request binding',async()=>{
    f.list.mockReset().mockResolvedValueOnce({items:[{id:'comment',isThreadedByMe:true}],hasNextPage:false}).mockResolvedValueOnce({items:[{id:'comment',isThreadedByMe:false}],hasNextPage:false});
    const client=new QueryClient();
    const a=await fetchUnifiedCollectionCommentsQuery(client,'fixture');
    f.id='b:session:1:User';f.scope++;
    const b=await fetchUnifiedCollectionCommentsQuery(client,'fixture');
    expect(a.items[0].isThreadedByMe).toBe(true);
    expect(b.items[0].isThreadedByMe).toBe(false);
    expect(f.list).toHaveBeenCalledTimes(2);
    expect(f.list.mock.calls[1][3]).toEqual({_securityIdentity:f.id,_authScope:f.scope});
    client.clear();
  });
});
