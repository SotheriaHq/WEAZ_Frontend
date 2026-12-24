import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoreStatus } from '@/api/StoreApi';
import { getActiveBrandMembership, setStoredActiveBrandId } from '@/lib/brandAccess';
import type { AuthUserDto } from '@/types/auth';
import { switchStudioWorkspace } from './studioWorkspaceSwitch';
import { PRIVATE_QUERY_ROOTS } from '@/query/queryKeys';
const mocked = vi.hoisted(() => ({ actor:'actor-a', identity:'a:session', invalidate:vi.fn(), clearSigned:vi.fn(), purgePersisted:vi.fn() }));
vi.mock('@/api/StoreApi',()=>({getStoreStatus:vi.fn()}));
vi.mock('@/api/httpClient',()=>({getApiSecurityIdentity:()=>mocked.identity}));
vi.mock('@/api/BrandApi',()=>({brandApi:{invalidateSignedUrlCache:mocked.invalidate}}));
vi.mock('@/hooks/useSignedFileUrl',()=>({clearSignedFileUrlSessionCache:mocked.clearSigned}));
vi.mock('@/query/queryPersistor',()=>({purgeWebPersistedQueryCache:mocked.purgePersisted}));
vi.mock('@/auth/sessionCleanup',()=>({readStoredWebUserId:()=>mocked.actor,purgeWebPrivateQueryCache:(client:QueryClient)=>client.removeQueries({predicate:q=>PRIVATE_QUERY_ROOTS.has(String(q.queryKey[0]))})}));
const profile = {id:'actor-a',type:'BRAND', activeBrandId:'brand-a',brandMemberships:['brand-a','brand-b'].map(brandId=>({brandId,status:'ACTIVE',role:'OWNER',isOwner:true}))} as AuthUserDto;
describe('server-confirmed Studio workspace selection',()=>{
 beforeEach(()=>{localStorage.clear(); setStoredActiveBrandId('brand-a'); mocked.actor='actor-a';mocked.identity='a:session';vi.clearAllMocks();});
 it('keeps original selection, cache, and view when status resolves the primary instead of requested second brand',async()=>{
  const client=new QueryClient(), reload=vi.fn(), key=['dashboard','home','actor-a','brand-a','30d'];
  client.setQueryData(key,{revenue:42});
  vi.mocked(getStoreStatus).mockResolvedValue({brandId:'brand-a'} as any);
  expect(await switchStudioWorkspace(profile,'brand-b',client,reload)).toBe('unavailable');
  expect(getActiveBrandMembership(profile)?.brandId).toBe('brand-a');
  expect(client.getQueryData(key)).toEqual({revenue:42}); expect(reload).not.toHaveBeenCalled(); expect(mocked.invalidate).not.toHaveBeenCalled();
 });
 it('changes local workspace only after exact server confirmation while purging private data, not public memory',async()=>{
  const client=new QueryClient(), reload=vi.fn(), key=['dashboard','home','actor-a','brand-a','30d'], publicKey=['runway','feedCategories'];
  client.setQueryData(key,{revenue:42});client.setQueryData(publicKey,['Dresses']);
  vi.mocked(getStoreStatus).mockResolvedValue({brandId:'brand-b'} as any);
  expect(await switchStudioWorkspace(profile,'brand-b',client,reload)).toBe('switched');
  expect(getStoreStatus).toHaveBeenCalledWith({forceRefresh:true,expectedBrandId:'brand-b'});
  expect(getActiveBrandMembership(profile)?.brandId).toBe('brand-b');
  expect(client.getQueryData(key)).toBeUndefined();expect(client.getQueryData(publicKey)).toEqual(['Dresses']);expect(reload).toHaveBeenCalledOnce();
  expect(mocked.invalidate).toHaveBeenCalledOnce();expect(mocked.clearSigned).toHaveBeenCalledOnce();
 });
 it('rejects account rotation during verification',async()=>{
  const client=new QueryClient(), reload=vi.fn();
  vi.mocked(getStoreStatus).mockImplementation(async()=>{mocked.identity='b:session';return {brandId:'brand-b'} as any;});
  expect(await switchStudioWorkspace(profile,'brand-b',client,reload)).toBe('unavailable');
  expect(getActiveBrandMembership(profile)?.brandId).toBe('brand-a');expect(reload).not.toHaveBeenCalled();
 });
});
