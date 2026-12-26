import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe,it,expect,vi,beforeEach } from 'vitest';
import { StoreFilterDrawer,type StoreFilterGroup } from '../StoreFilterDrawer';
import { searchStudioProducts } from '../studioProductSearch';
import type { StoreSearchResult } from '../StudioProductLiveSearch';
const actor='11111111-1111-4111-8111-111111111111';const brand='22222222-2222-4222-8222-222222222222';
const mock=vi.hoisted(()=>({get:vi.fn(),session:1,identity:'11111111-1111-4111-8111-111111111111:token'}));
vi.mock('@/api/httpClient',()=>({apiClient:{get:mock.get},getApiSessionScope:()=>mock.session,getApiSecurityIdentity:()=>mock.identity}));
const scope={actor,brand,session:1,identity:actor+':token'};
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const result=(n:number,title:string):StoreSearchResult=>({id:id(n),title,status:'Published',action:'View product',destination:'/studio/store/products/'+id(n)});
const group=(onChange=vi.fn()):StoreFilterGroup=>({key:'status',label:'Status',value:'all',defaultValue:'all',options:[{value:'all',label:'All'},{value:'draft',label:'Draft'}],onChange});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const map=(p:{id:string;name:string;brandId:string})=>result(Number(p.id.slice(-1)),p.name);
describe('Studio live product search',()=>{
 beforeEach(()=>{vi.clearAllMocks();mock.session=1;mock.identity=scope.identity;});
 it('debounces partial input, discards old requests and opens exact highlighted result without applying filters',async()=>{
  const pending:Array<{query:string;signal:AbortSignal;resolve:(value:{items:StoreSearchResult[];more:boolean})=>void}>=[];
  const search=vi.fn((query:string,_filters:Record<string,string>,signal:AbortSignal)=>new Promise<{items:StoreSearchResult[];more:boolean}>(resolve=>pending.push({query,signal,resolve})));const select=vi.fn(),apply=vi.fn(),close=vi.fn();
  render(<MemoryRouter><StoreFilterDrawer open title="Filter products" groups={[group()]} onSearchChange={apply} onClose={close} liveSearch={{scopeKey:'a',search,onSelect:select}}/></MemoryRouter>);
  const input=screen.getByRole('combobox',{name:'Search'});
  fireEvent.change(input,{target:{value:'N'}});fireEvent.change(input,{target:{value:'Na'}});
  expect(search).not.toHaveBeenCalled();await waitFor(()=>expect(pending).toHaveLength(1));
  expect(pending[0].query).toBe('Na');fireEvent.change(input,{target:{value:'Navy'}});
  expect(pending[0].signal.aborted).toBe(true);await waitFor(()=>expect(pending).toHaveLength(2));
  await act(async()=>pending[0].resolve({items:[result(1,'Old match')],more:false}));
  expect(screen.queryByText('Old match')).not.toBeInTheDocument();
  await act(async()=>pending[1].resolve({items:[result(2,'Navy suit'),result(3,'Navy shoes')],more:false}));
  expect(screen.getByRole('option',{name:/Navy suit/})).toBeVisible();
  fireEvent.keyDown(input,{key:'ArrowDown'});fireEvent.keyDown(input,{key:'ArrowDown'});
  expect(screen.getByRole('option',{name:/Navy shoes/})).toHaveAttribute('aria-selected','true');
  fireEvent.keyDown(input,{key:'Enter'});expect(select).toHaveBeenCalledExactlyOnceWith(result(3,'Navy shoes'));expect(apply).not.toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
 });
 it('refreshes on draft filter changes, shows empty and error without shaking background or applying, and Escape dismisses suggestions first',async()=>{
  const search=vi.fn(async(_query:string,filters:Record<string,string>)=>{if(filters.status==='draft')throw Error('unavailable');return {items:[],more:false};});const close=vi.fn(),apply=vi.fn(),status=vi.fn();
  render(<MemoryRouter><main data-testid="background-grid">Persistent catalog</main><StoreFilterDrawer open title="Filter products" groups={[group(status)]} onClose={close} onSearchChange={apply} liveSearch={{scopeKey:'a',search,onSelect:vi.fn()}}/></MemoryRouter>);
  const input=screen.getByRole('combobox');const background=screen.getByTestId('background-grid');const area=screen.getByTestId('studio-live-search-results');
  fireEvent.change(input,{target:{value:'missing'}});expect(await screen.findByText('No matching products.')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Draft'}));expect(await screen.findByText('Search unavailable. Filters are unchanged.')).toBeVisible();
  expect(screen.getByTestId('background-grid')).toBe(background);expect(screen.getByTestId('studio-live-search-results')).toBe(area);expect(area).toHaveClass('h-36','overflow-y-auto');
  expect(search).toHaveBeenLastCalledWith('missing',{status:'draft'},expect.any(AbortSignal));expect(status).not.toHaveBeenCalled();
  fireEvent.keyDown(input,{key:'Escape'});expect(close).not.toHaveBeenCalled();fireEvent.keyDown(input,{key:'Escape'});expect(close).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'Show results'}));expect(status).toHaveBeenCalledWith('draft');expect(apply).toHaveBeenCalledWith('missing');
 });
 it('remounts a scoped search without exposing a late prior actor response',async()=>{
  let resolveOld!:(v:{items:StoreSearchResult[];more:boolean})=>void;const old=vi.fn(()=>new Promise<{items:StoreSearchResult[];more:boolean}>(r=>resolveOld=r));const next=vi.fn(async()=>({items:[result(2,'New actor Navy')],more:false}));
  const view=(key:string,search:typeof old|typeof next)=><MemoryRouter><StoreFilterDrawer key={key} open title="Filter products" groups={[group()]} search="Navy" onSearchChange={vi.fn()} onClose={vi.fn()} liveSearch={{scopeKey:key,search,onSelect:vi.fn()}}/></MemoryRouter>;
  const mounted=render(view('old',old));await waitFor(()=>expect(old).toHaveBeenCalled());mounted.rerender(view('new',next));await act(async()=>resolveOld({items:[result(1,'Old actor Navy')],more:false}));expect(screen.queryByText('Old actor Navy')).not.toBeInTheDocument();expect(await screen.findByText('New actor Navy')).toBeVisible();
 });
 it('requests only the active brand with scoped query, collection/status and paging, and rejects foreign-hydrated records',async()=>{
  const records=Array.from({length:24},(_,i)=>({id:id(i+1),name:i===0?'Navy old':'Unmatched',brandId:brand}));
  mock.get.mockResolvedValueOnce({data:{items:records,total:25}}).mockResolvedValueOnce({data:{items:[{id:id(25),name:'navy new',brandId:brand}],total:25}});
  const answer=await searchStudioProducts(scope,'NaVy',{status:'draft',collection:id(30),sort:'price_asc'},new AbortController().signal,p=>map(p as Parameters<typeof map>[0]));
  expect(answer.items.map(x=>x.title)).toEqual(['Navy old','navy new']);expect(mock.get).toHaveBeenCalledTimes(2);expect(mock.get).toHaveBeenCalledWith(`/brands/${brand}/products`,expect.objectContaining({params:expect.objectContaining({page:2,search:'NaVy',collectionId:id(30),publicationStatus:'DRAFT',sortBy:'price_asc'})}));
  mock.get.mockResolvedValueOnce({data:{items:[{id:id(1),name:'Navy wrong owner',brandId:id(99)}],total:1}});await expect(searchStudioProducts(scope,'Navy',{},new AbortController().signal,()=>null)).rejects.toThrow('Unexpected store product');
 });
 it('rejects stale or aborted scope before publishing results',async()=>{
  let resolve!:(v:unknown)=>void;mock.get.mockImplementationOnce(()=>new Promise(r=>resolve=r));const signal=new AbortController();const pending=searchStudioProducts(scope,'Navy',{},signal.signal,()=>null);await sleep(5);mock.session++;resolve({data:{items:[],total:0}});await expect(pending).rejects.toThrow('Store session changed');
 });
});
