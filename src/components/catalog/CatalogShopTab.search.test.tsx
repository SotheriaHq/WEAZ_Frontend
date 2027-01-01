import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ProductLayerHost from './ProductLayerHost';
import { useProductLayerSecurityFence } from './productLayerNavigation';
import { beforeEach,describe,expect,it,vi } from 'vitest';
import CatalogShopTab from './CatalogShopTab';
import { queryKeys } from '@/query/queryKeys';
const mock=vi.hoisted(()=>({get:vi.fn(),post:vi.fn(),delete:vi.fn(),authenticated:false,collections:[] as unknown[],scope:1,identity:null as string|null,listeners:new Set<()=>void>()}));
vi.mock('@/api/httpClient',async(importOriginal)=>({...await importOriginal<typeof import('@/api/httpClient')>(),apiClient:{get:mock.get,post:mock.post,delete:mock.delete},getApiSessionScope:()=>mock.scope,getApiSecurityIdentity:()=>mock.identity,subscribeAccessToken:(f:()=>void)=>{mock.listeners.add(f);return()=>mock.listeners.delete(f)}}));
vi.mock('react-redux',()=>({useSelector:(fn:(state:any)=>unknown)=>fn({user:{isAuthenticated:mock.authenticated}})}));
vi.mock('@/api/BrandApi',()=>({brandApi:{getCollections:vi.fn(async()=>mock.collections)}}));
vi.mock('@/query/queries',()=>({useSavedBatchStatusQuery:()=>({})}));
vi.mock('@/components/designs/StoreProductCard',()=>({default:({product,onViewProduct}:{product:{name:string};onViewProduct:(p:unknown)=>void})=><button type="button" onClick={()=>onViewProduct(product)}>{product.name}</button>}));
vi.mock('@/components/catalog/InlineProductDetail',()=>({default:({product,onBack}:{product:{name:string};onBack:()=>void})=><div><h1>{product.name}</h1><button onClick={onBack}>Back to products</button></div>}));
vi.mock('@/pages/catalog/ProductDetailsPage',()=>({default:function MockProductDetails({resolvedProductId,onLayerReadyChange}:{resolvedProductId:string;onLayerReadyChange?:(ready:boolean)=>void}){
  useEffect(()=>{onLayerReadyChange?.(true)},[onLayerReadyChange]);
  return <h1>{resolvedProductId==='navy'?'Navy Public Product':resolvedProductId}</h1>;
}}));
vi.mock('@/components/catalog/InlineStoreCollectionView',()=>({default:()=>null}));
vi.mock('@/components/market/MarketSuggestionBlocks',()=>({default:()=>null}));
vi.mock('@/components/designs/StoreEmptyState',()=>({default:()=>null}));
const brand='brand-fixture';
const product=(id:string,name:string,publicationStatus='PUBLISHED',brandId=brand)=>({id,name,brandId,publicationStatus,isActive:true,colors:[],sizes:[],isOutOfStock:false,brand:{id:brandId,name:'Fixture'}});
const ownerId='owner-fixture';
const page=(items:unknown[],catalogScope:unknown={brandId:brand,ownerId})=>({data:{catalogScope,items,total:items.length,hasNextPage:false,nextCursor:null}});
function LayerFixture({brandId,owner,compact}:{brandId:string;owner:boolean;compact:boolean}){
 const {active}=useProductLayerSecurityFence();const location=useLocation();
 return <><div inert={active} aria-hidden={active||undefined}><CatalogShopTab brandId={brandId} isStoreOpen isOwner={owner} compactMobile={compact}/></div><output data-testid="fixture-route">{location.pathname}{location.search}</output><ProductLayerHost/></>;
}
function mount(owner=false,compact=false,requestedId=brand){const query=new QueryClient({defaultOptions:{queries:{retry:false}}});const view=(b=requestedId)=> <QueryClientProvider client={query}><MemoryRouter><LayerFixture brandId={b} owner={owner} compact={compact}/></MemoryRouter></QueryClientProvider>;return {...render(view()),view,query};}
describe('Catalog Store interactive search',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('matchMedia',vi.fn((media:string)=>({matches:false,media,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})));mock.scope=1;mock.identity=null;mock.authenticated=false;mock.collections=[];mock.post.mockResolvedValue({data:{}});mock.delete.mockResolvedValue({data:{}});mock.get.mockImplementation(async (path,opts)=>path.endsWith('/categories')?{data:[]}:(opts?.params?.q?page([product('navy','Navy Public Product'),product('draft','Navy Private Draft','DRAFT'),product('foreign','Navy Foreign','PUBLISHED','different-brand')]):page([product('linen','Linen product')])));});
 it.each([false,true])('selects only published current-brand suggestions, preserving public-layer or owner-inline Back (%s owner)',async(owner)=>{
  mount(owner);await screen.findByRole('button',{name:'Linen product'});fireEvent.click(screen.getByRole('button',{name:'Open search'}));const input=screen.getByRole('combobox',{name:'Search'});
  fireEvent.change(input,{target:{value:'NaVy'}});expect(await screen.findByRole('option',{name:'Navy Public Product'})).toBeVisible();
  expect(screen.queryByRole('option',{name:'Navy Private Draft'})).not.toBeInTheDocument();expect(screen.queryByRole('option',{name:'Navy Foreign'})).not.toBeInTheDocument();
  fireEvent.keyDown(input,{key:'ArrowDown'});await waitFor(()=>expect(screen.getByRole('option',{name:'Navy Public Product'})).toHaveAttribute('aria-selected','true'));fireEvent.keyDown(input,{key:'Enter'});
  await waitFor(()=>expect(screen.getByRole('heading',{name:'Navy Public Product'})).toBeVisible());
  expect(screen.getByTestId('fixture-route').textContent).toContain(owner?'productId=navy':'productLayer=navy');
  if(!owner)expect(screen.getByRole('dialog',{name:'Product details'})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:owner?'Back to products':'Previous product or listing'}));
  expect(await screen.findByRole('button',{name:'Navy Public Product'})).toBeVisible();expect(screen.getByTestId('fixture-route').textContent).toBe('/');
 });
 it('does not publish late old query or prior actor results and distinguishes empty',async()=>{
  let resolveOld!:(r:unknown)=>void;mock.get.mockImplementation(async(path,opts)=>{if(path.endsWith('/categories'))return {data:[]};const q=opts?.params?.q;if(q==='Old')return new Promise(r=>resolveOld=r);if(q==='New')return page([product('new','New match')]);return page([]);});
  mount();fireEvent.click(screen.getByRole('button',{name:'Open search'}));const input=screen.getByRole('combobox',{name:'Search'});fireEvent.change(input,{target:{value:'Old'}});await waitFor(()=>expect(resolveOld).toBeTypeOf('function'));fireEvent.change(input,{target:{value:'New'}});expect(await screen.findByRole('option',{name:'New match'})).toBeVisible();await act(async()=>resolveOld(page([product('old','Old match')])));expect(screen.queryByRole('option',{name:'Old match'})).not.toBeInTheDocument();
  fireEvent.change(input,{target:{value:'Missing'}});expect(await screen.findByText('No matching products in loaded results.')).toBeVisible();
  act(()=>{mock.scope++;mock.identity='other-session';mock.listeners.forEach(f=>f());});expect(screen.queryByRole('listbox',{name:'Matching store products'})).not.toBeInTheDocument();
 });
 it('shows a retryable search failure rather than a false empty result',async()=>{
  let failed=true;mock.get.mockImplementation(async(path,opts)=>{if(path.endsWith('/categories'))return {data:[]};if(opts?.params?.q&&failed)throw Error('Temporary unavailable');return page(opts?.params?.q?[product('navy','Navy retry matched')]:[]);});
  mount();fireEvent.click(screen.getByRole('button',{name:'Open search'}));fireEvent.change(screen.getByRole('combobox',{name:'Search'}),{target:{value:'Navy'}});
  expect(await screen.findByText('Search unavailable.')).toBeVisible();expect(screen.queryByText('No matching products in loaded results.')).not.toBeInTheDocument();
  failed=false;fireEvent.click(screen.getByRole('button',{name:'Retry search'}));expect(await screen.findByRole('option',{name:'Navy retry matched'})).toBeVisible();
 });
 it('never shows previous-brand suggestions after switching storefronts during a pending read',async()=>{
  const other='brand-other';let resolveOld!:(r:unknown)=>void;
  mock.get.mockImplementation(async(path,opts)=>{if(path.endsWith('/categories'))return {data:[]};const q=opts?.params?.q;if(!q)return page([]);if(path.includes('/'+brand+'/'))return new Promise(r=>resolveOld=r);return page([product('other','Navy other storefront','PUBLISHED',other)],{brandId:other,ownerId:'other-owner'});});
  const mounted=mount();fireEvent.click(screen.getByRole('button',{name:'Open search'}));fireEvent.change(screen.getByRole('combobox',{name:'Search'}),{target:{value:'Navy'}});
  await waitFor(()=>expect(resolveOld).toBeTypeOf('function'));mounted.rerender(mounted.view(other));
  expect(screen.queryByRole('listbox',{name:'Matching store products'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Open search'}));fireEvent.change(screen.getByRole('combobox',{name:'Search'}),{target:{value:'Navy'}});
  expect(await screen.findByRole('option',{name:'Navy other storefront'})).toBeVisible();await act(async()=>resolveOld(page([product('prior','Navy previous storefront')])));
  expect(screen.queryByRole('option',{name:'Navy previous storefront'})).not.toBeInTheDocument();expect(screen.getByRole('option',{name:'Navy other storefront'})).toBeVisible();
 });
 it('resolves a distinct owner id for public product cards, search and layer selection',async()=>{
  mount(false,false,ownerId);
  expect(await screen.findByRole('button',{name:'Linen product'})).toBeVisible();
  expect(mock.get).toHaveBeenCalledWith('/brands/'+ownerId+'/products',expect.anything());
  fireEvent.click(screen.getByRole('button',{name:'Open search'}));
  const input=screen.getByRole('combobox',{name:'Search'});
  fireEvent.change(input,{target:{value:'Navy'}});
  const option=await screen.findByRole('option',{name:'Navy Public Product'});
  expect(screen.queryByRole('option',{name:'Navy Foreign'})).not.toBeInTheDocument();
  expect(screen.queryByRole('option',{name:'Navy Private Draft'})).not.toBeInTheDocument();
  fireEvent.click(option);
  await waitFor(()=>expect(screen.getByRole('heading',{name:'Navy Public Product'})).toBeVisible());
  expect(screen.getByTestId('fixture-route').textContent).toBe('/?productLayer=navy');
  expect(screen.getByRole('dialog',{name:'Product details'})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Collapse product details'}));
  expect(await screen.findByRole('button',{name:'Navy Public Product'})).toBeVisible();
  expect(screen.getByTestId('fixture-route').textContent).toBe('/');
 });
 it.each([undefined,null,{}, {brandId:'other',ownerId:'other-owner'}, {brandId:brand}, {brandId:brand,ownerId:''}])('fails closed on missing, malformed or foreign catalog scope %j',async(scope)=>{
  mock.get.mockImplementation(async(path,opts)=>path.endsWith('/categories')?{data:[]}:(opts?.params?.q?{data:{items:[product('navy','Navy must not leak')],total:1,hasNextPage:false,nextCursor:null,...(scope===undefined?{}:{catalogScope:scope})}}:page([])));
  mount(false,false,ownerId);
  fireEvent.click(screen.getByRole('button',{name:'Open search'}));
  fireEvent.change(screen.getByRole('combobox',{name:'Search'}),{target:{value:'Navy'}});
  await waitFor(()=>expect(mock.get).toHaveBeenCalledWith('/brands/'+ownerId+'/products',expect.objectContaining({params:expect.objectContaining({q:'Navy'})})),{timeout:5000});
  expect(await screen.findByText('Search unavailable.',undefined,{timeout:5000})).toBeVisible();
  expect(screen.queryByRole('option',{name:'Navy must not leak'})).not.toBeInTheDocument();
  expect(screen.queryByText('No matching products in loaded results.')).not.toBeInTheDocument();
 });
 it('offers the same scoped search in compact visitor filter layer',async()=>{
  mount(false,true);const details=await screen.findByText(/Filter and sort/);fireEvent.click(details);const input=screen.getByRole('combobox',{name:'Search this store'});fireEvent.change(input,{target:{value:'Navy'}});const list=await screen.findByRole('listbox',{name:'Matching store products'});expect(await within(list).findByRole('option',{name:'Navy Public Product'})).toBeVisible();fireEvent.keyDown(input,{key:'Escape'});expect(screen.queryByRole('listbox',{name:'Matching store products'})).not.toBeInTheDocument();
 });

 it('saves and unsaves the exact public collection once, synchronizing clip status and invalidating the profile list',async()=>{
  const id='bc692576-3808-4f74-8f4f-0dcfcadb1784';
  const otherId='5799d0a9-0cbf-4b14-a67c-d8bc9464a441';
  mock.authenticated=true;
  mock.collections=[
    {id,title:'Public Capsule',status:'PUBLISHED',publicationStatus:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,itemCount:1},
    {id:otherId,title:'Private Capsule',status:'DRAFT',visibility:'PRIVATE',isAvailableInStore:true,itemCount:1},
  ];
  let resolveSave!:(value:unknown)=>void;
  mock.post.mockImplementationOnce(()=>new Promise(r=>{resolveSave=r;}));
  const {query}=mount();
  const button=await screen.findByRole('button',{name:/^Save collection$/});
  const key=queryKeys.saved.batch('COLLECTION',[id,otherId]);
  const otherBatch=queryKeys.saved.batch('COLLECTION',[id]);
  query.setQueryData(key,{[id]:false,[otherId]:false});
  query.setQueryData(otherBatch,{[id]:false});
  query.setQueryData(['saved','me'],[]);
  expect(screen.queryByText('Private Capsule')).not.toBeInTheDocument();

  fireEvent.click(button);
  fireEvent.click(button);
  expect(mock.post).toHaveBeenCalledTimes(1);
  expect(mock.post).toHaveBeenCalledWith('/saved',{targetType:'COLLECTION',targetId:id});
  expect(button).toBeDisabled();
  expect(screen.getByRole('heading',{name:'Featured Collections'})).toBeVisible();
  await act(async()=>resolveSave({data:{}}));
  const unsave=await screen.findByRole('button',{name:/^Unsave collection$/});
  expect(unsave).toBeEnabled();
  expect(query.getQueryData(queryKeys.saved.status('COLLECTION',id))).toBe(true);
  expect(query.getQueryData(key)).toEqual({[id]:true,[otherId]:false});
  expect(query.getQueryData(otherBatch)).toEqual({[id]:true});
  expect(query.getQueryState(['saved','me'])?.isInvalidated).toBe(true);
  expect(screen.getByRole('heading',{name:'Featured Collections'})).toBeVisible();

  fireEvent.click(unsave);
  await waitFor(()=>expect(screen.getByRole('button',{name:/^Save collection$/})).toBeEnabled());
  expect(mock.delete).toHaveBeenCalledTimes(1);
  expect(mock.delete).toHaveBeenCalledWith('/saved',{data:{targetType:'COLLECTION',targetId:id}});
  expect(query.getQueryData(queryKeys.saved.status('COLLECTION',id))).toBe(false);
  expect(query.getQueryData(otherBatch)).toEqual({[id]:false});
 });

 it('releases the collection busy state on save failure and ignores an old actor’s late success',async()=>{
  const id='bc692576-3808-4f74-8f4f-0dcfcadb1784';
  mock.authenticated=true;
  mock.collections=[{id,title:'Public Capsule',status:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,itemCount:1}];
  mock.post.mockRejectedValueOnce(new Error('Unavailable'));
  const {query}=mount();
  fireEvent.click(await screen.findByRole('button',{name:/^Save collection$/}));
  await waitFor(()=>expect(screen.getByRole('button',{name:/^Save collection$/})).toBeEnabled());
  expect(query.getQueryData(queryKeys.saved.status('COLLECTION',id))).toBeUndefined();

  let resolveSave!:(value:unknown)=>void;
  mock.post.mockImplementationOnce(()=>new Promise(r=>{resolveSave=r;}));
  fireEvent.click(screen.getByRole('button',{name:/^Save collection$/}));
  await waitFor(()=>expect(resolveSave).toBeTypeOf('function'));
  act(()=>{mock.scope++;mock.identity='new-actor';mock.listeners.forEach(f=>f());});
  await act(async()=>resolveSave({data:{}}));
  expect(query.getQueryData(queryKeys.saved.status('COLLECTION',id))).toBeUndefined();
  expect(await screen.findByRole('button',{name:/^Save collection$/})).toBeEnabled();
 });

 it('cancels the exact stale single collection status read before committing a save',async()=>{
  const id='bc692576-3808-4f74-8f4f-0dcfcadb1784';
  mock.authenticated=true;
  mock.collections=[{id,title:'Public Capsule',status:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,itemCount:1}];
  const {query}=mount();
  const button=await screen.findByRole('button',{name:/^Save collection$/});
  const key=queryKeys.saved.status('COLLECTION',id);
  let resolveOld!:(saved:boolean)=>void;
  const staleRead=query.fetchQuery({queryKey:key,queryFn:()=>new Promise<boolean>(resolve=>{resolveOld=resolve;})}).catch(()=>undefined);
  await waitFor(()=>expect(resolveOld).toBeTypeOf('function'));
  fireEvent.click(button);
  await screen.findByRole('button',{name:/^Unsave collection$/});
  expect(query.getQueryData(key)).toBe(true);
  await act(async()=>{resolveOld(false);await staleRead;});
  expect(query.getQueryData(key)).toBe(true);
  expect(query.getQueryState(key)?.fetchStatus).toBe('idle');
  expect(mock.post).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button',{name:/^Unsave collection$/})).toBeEnabled();
 });

 it.each([['Enter','{Enter}'],['Space',' ']])('keeps desktop collection %s Save/Unsave activation separate from outer card navigation',async(_name,key)=>{
  const id='bc692576-3808-4f74-8f4f-0dcfcadb1784';
  mock.authenticated=true;
  mock.collections=[{id,title:'Public Capsule',status:'PUBLISHED',visibility:'PUBLIC',isAvailableInStore:true,itemCount:1}];
  const user=userEvent.setup();
  const original=Object.getOwnPropertyDescriptor(Element.prototype,'scrollIntoView');
  Object.defineProperty(Element.prototype,'scrollIntoView',{value:vi.fn(),configurable:true});
  try {
  mount();
  const button=await screen.findByRole('button',{name:/^Save collection$/});
  button.focus();
  expect(button).toHaveFocus();
  await user.keyboard(key);
  const unsave=await screen.findByRole('button',{name:/^Unsave collection$/});
  expect(mock.post).toHaveBeenCalledExactlyOnceWith('/saved',{targetType:'COLLECTION',targetId:id});
  expect(screen.queryByLabelText('Collection details')).not.toBeInTheDocument();
  unsave.focus();
  await user.keyboard(key);
  const save=await screen.findByRole('button',{name:/^Save collection$/});
  expect(mock.delete).toHaveBeenCalledExactlyOnceWith('/saved',{data:{targetType:'COLLECTION',targetId:id}});
  expect(screen.queryByLabelText('Collection details')).not.toBeInTheDocument();

  // The parent card still opens normally when it, not the nested Save, has focus.
   const card=save.closest('[role="button"]') as HTMLElement;
   expect(card).not.toBeNull();
   card.focus();
   expect(card).toHaveFocus();
   await user.keyboard(key);
   expect(await screen.findByLabelText('Collection details')).toBeVisible();
   await act(async()=>{await new Promise(resolve=>requestAnimationFrame(()=>resolve(undefined)));});
   expect(mock.post).toHaveBeenCalledTimes(1);
   expect(mock.delete).toHaveBeenCalledTimes(1);
  } finally {
   if(original)Object.defineProperty(Element.prototype,'scrollIntoView',original);
   else Reflect.deleteProperty(Element.prototype,'scrollIntoView');
  }
 });
 it('asks for only the categories this store uses',async()=>{
  mount();await screen.findByRole('button',{name:'Linen product'});
  await waitFor(()=>expect(mock.get).toHaveBeenCalledWith('/products/categories',expect.objectContaining({params:{brandId:brand}})));
 });
});
