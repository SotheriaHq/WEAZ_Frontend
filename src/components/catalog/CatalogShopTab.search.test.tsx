import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach,describe,expect,it,vi } from 'vitest';
import CatalogShopTab from './CatalogShopTab';
const mock=vi.hoisted(()=>({get:vi.fn(),scope:1,identity:null as string|null,listeners:new Set<()=>void>()}));
vi.mock('@/api/httpClient',async(importOriginal)=>({...await importOriginal<typeof import('@/api/httpClient')>(),apiClient:{get:mock.get},getApiSessionScope:()=>mock.scope,getApiSecurityIdentity:()=>mock.identity,subscribeAccessToken:(f:()=>void)=>{mock.listeners.add(f);return()=>mock.listeners.delete(f)}}));
vi.mock('react-redux',()=>({useSelector:(fn:(state:any)=>unknown)=>fn({user:{isAuthenticated:false}})}));
vi.mock('@/api/BrandApi',()=>({brandApi:{getCollections:vi.fn(async()=>[])}}));
vi.mock('@/query/queries',()=>({useSavedBatchStatusQuery:()=>({})}));
vi.mock('@/components/designs/StoreProductCard',()=>({default:({product,onViewProduct}:{product:{name:string};onViewProduct:(p:unknown)=>void})=><button type="button" onClick={()=>onViewProduct(product)}>{product.name}</button>}));
vi.mock('@/components/catalog/InlineProductDetail',()=>({default:({product,onBack}:{product:{name:string};onBack:()=>void})=><div><h1>{product.name}</h1><button onClick={onBack}>Back to products</button></div>}));
vi.mock('@/components/catalog/InlineStoreCollectionView',()=>({default:()=>null}));
vi.mock('@/components/market/MarketSuggestionBlocks',()=>({default:()=>null}));
vi.mock('@/components/designs/StoreEmptyState',()=>({default:()=>null}));
const brand='brand-fixture';
const product=(id:string,name:string,publicationStatus='PUBLISHED',brandId=brand)=>({id,name,brandId,publicationStatus,isActive:true,colors:[],sizes:[],isOutOfStock:false,brand:{id:brandId,name:'Fixture'}});
const ownerId='owner-fixture';
const page=(items:unknown[],catalogScope:unknown={brandId:brand,ownerId})=>({data:{catalogScope,items,total:items.length,hasNextPage:false,nextCursor:null}});
function mount(owner=false,compact=false,requestedId=brand){const query=new QueryClient({defaultOptions:{queries:{retry:false}}});const view=(b=requestedId)=> <QueryClientProvider client={query}><MemoryRouter><CatalogShopTab brandId={b} isStoreOpen isOwner={owner} compactMobile={compact}/></MemoryRouter></QueryClientProvider>;return {...render(view()),view};}
describe('Catalog Store interactive search',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('matchMedia',vi.fn((media:string)=>({matches:false,media,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})));mock.scope=1;mock.identity=null;mock.get.mockImplementation(async (path,opts)=>path.endsWith('/categories')?{data:[]}:(opts?.params?.q?page([product('navy','Navy Public Product'),product('draft','Navy Private Draft','DRAFT'),product('foreign','Navy Foreign','PUBLISHED','different-brand')]):page([product('linen','Linen product')])));});
 it.each([false,true])('selects only published current-brand suggestions, preserving inline Back (%s owner)',async(owner)=>{
  mount(owner);await screen.findByRole('button',{name:'Linen product'});fireEvent.click(screen.getByRole('button',{name:'Open search'}));const input=screen.getByRole('combobox',{name:'Search'});
  fireEvent.change(input,{target:{value:'NaVy'}});expect(await screen.findByRole('option',{name:'Navy Public Product'})).toBeVisible();
  expect(screen.queryByRole('option',{name:'Navy Private Draft'})).not.toBeInTheDocument();expect(screen.queryByRole('option',{name:'Navy Foreign'})).not.toBeInTheDocument();
  fireEvent.keyDown(input,{key:'ArrowDown'});await waitFor(()=>expect(screen.getByRole('option',{name:'Navy Public Product'})).toHaveAttribute('aria-selected','true'));fireEvent.keyDown(input,{key:'Enter'});
  expect(await screen.findByRole('heading',{name:'Navy Public Product'})).toBeVisible();fireEvent.click(screen.getByRole('button',{name:'Back to products'}));expect(screen.getByRole('button',{name:'Navy Public Product'})).toBeVisible();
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
 it('resolves a distinct owner id for public product cards, search and inline selection',async()=>{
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
  expect(await screen.findByRole('heading',{name:'Navy Public Product'})).toBeVisible();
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
});
