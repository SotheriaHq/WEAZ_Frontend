import { apiClient, getApiSecurityIdentity, getApiSessionScope } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';
import type { StoreSearchPage, StoreSearchResult } from './StudioProductLiveSearch';

const PAGE_SIZE=24;
const MAX_PAGES=3;
const MAX_RESULTS=12;
const statusParams:Record<string,string>={draft:'DRAFT',in_review:'IN_REVIEW',changes_requested:'CHANGES_REQUESTED',rejected:'REJECTED'};
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
export type ProductSearchScope={actor:string;brand:string;session:number;identity:string};
export function isCurrentProductSearchScope(scope:ProductSearchScope){
  return getApiSessionScope()===scope.session&&getApiSecurityIdentity()===scope.identity&&scope.identity.split(':')[0]===scope.actor;
}
export async function searchStudioProducts<T extends {id:string;name:string;brandId?:string}>(scope:ProductSearchScope,query:string,filters:Record<string,string>,signal:AbortSignal,
  map:(product:T)=>StoreSearchResult|null):Promise<StoreSearchPage>{
  if(!validId(scope.brand)||!isCurrentProductSearchScope(scope)||signal.aborted)throw Error('Store session unavailable');
  const term=query.trim();if(!term)return {items:[],more:false};
  const status=filters.status??'all';const collection=filters.collection??'all';
  const sortBy=['newest','popular','price_asc','price_desc'].includes(filters.sort)?filters.sort:'newest';
  const results:StoreSearchResult[]=[];const seen=new Set<string>();
  let scanned=0,total=0;
  for(let page=1;page<=MAX_PAGES;page++){
    if(signal.aborted||!isCurrentProductSearchScope(scope))throw Error('Store session changed');
    const response=await apiClient.get(`/brands/${scope.brand}/products`,{params:{page,limit:PAGE_SIZE,search:term,sortBy,
      collectionId:collection==='all'?undefined:collection,
      publicationStatus:statusParams[status],isActive:status==='active'?true:undefined,isFeatured:status==='featured'?true:undefined,
      includeDeleted:status==='deleted'?true:undefined,onlyDeleted:status==='deleted'?true:undefined},signal});
    if(signal.aborted||!isCurrentProductSearchScope(scope))throw Error('Store session changed');
    const data=unwrapApiResponse<{items?:T[];total?:number}>(response.data);
    if(!Array.isArray(data?.items)||typeof data.total!=='number'||!Number.isSafeInteger(data.total)||data.total<0||data.items.length>PAGE_SIZE)throw Error('Unavailable product search response');
    total=data.total;scanned+=data.items.length;
    for(const item of data.items){
      if(!validId(item?.id)||typeof item.name!=='string'||!item.name.trim()||item.brandId!==scope.brand)throw Error('Unexpected store product');
      if(seen.has(item.id))continue;seen.add(item.id);
      if(!item.name.toLowerCase().includes(term.toLowerCase()))continue;
      const result=map(item);if(result)results.push(result);
    }
    if(results.length>=MAX_RESULTS||scanned>=total||data.items.length===0)break;
  }
  return {items:results.slice(0,MAX_RESULTS),more:results.length>MAX_RESULTS||scanned<total};
}
