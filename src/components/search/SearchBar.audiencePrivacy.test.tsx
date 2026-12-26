import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import type { SearchSuggestionResponse } from '@/types/search';
import { storeRecentSearch } from '@/lib/searchHistory';
import SearchBarWithSuggestions from './SearchBarWithSuggestions';

const fixture=vi.hoisted(()=>({
  id:'actor-A' as string|null, loading:false, restoring:false, suggest:vi.fn(),
}));
vi.mock('react-redux',()=>({
  useSelector:(select:(value:unknown)=>unknown)=>select({user:{isAuthenticated:fixture.id!==null,profile:fixture.id?{id:fixture.id}:null}}),
}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({loading:fixture.loading,restoring:fixture.restoring})}));
vi.mock('@/api/SearchApi',()=>({default:{suggest:fixture.suggest}}));

const suggestions=(term:string):SearchSuggestionResponse=>({
  query:'',normalizedQuery:'',recent:[{query:term,href:'/search?q='+encodeURIComponent(term)}],
  trending:[],profiles:{items:[],total:0},products:{items:[],total:0},brands:{items:[],total:0},designs:{items:[],total:0},storeCollections:{items:[],total:0},tags:[],
});
const mount=()=> <MemoryRouter><SearchBarWithSuggestions collapsible={false} enableGlobalShortcut={false} /></MemoryRouter>;
const deferred=<T,>()=>{let resolve!:(data:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {resolve,promise};};

beforeEach(()=>{
  localStorage.clear();sessionStorage.clear();fixture.id='actor-A';fixture.loading=false;fixture.restoring=false;fixture.suggest.mockReset();
});

it('never shows the previous local or server Recent terms during auth transition or guest search',async()=>{
  storeRecentSearch('Previous private local','actor:actor-A');
  const old=deferred<SearchSuggestionResponse>(), guest=deferred<SearchSuggestionResponse>();
  fixture.suggest.mockReturnValueOnce(old.promise).mockReturnValueOnce(guest.promise);
  const {rerender}=render(mount());
  fireEvent.focus(screen.getByRole('combobox'));
  expect(await screen.findByRole('option',{name:/previous private local/i})).toBeVisible();
  await waitFor(()=>expect(fixture.suggest).toHaveBeenCalledTimes(1));

  fixture.loading=true;
  rerender(mount());
  expect(screen.queryByRole('option',{name:/previous private local/i})).not.toBeInTheDocument();
  fireEvent.focus(screen.getByRole('combobox'));
  expect(fixture.suggest).toHaveBeenCalledTimes(1);

  fixture.id=null;fixture.loading=false;
  rerender(mount());
  fireEvent.focus(screen.getByRole('combobox'));
  await waitFor(()=>expect(fixture.suggest).toHaveBeenCalledTimes(2));
  act(()=>old.resolve(suggestions('Previous private server')));
  expect(screen.queryByRole('option',{name:/previous private server/i})).not.toBeInTheDocument();
  expect(screen.queryByRole('option',{name:/previous private local/i})).not.toBeInTheDocument();
  act(()=>guest.resolve(suggestions('Guest term')));
  expect(await screen.findByRole('option',{name:/guest term/i})).toBeVisible();
  expect(screen.queryByRole('option',{name:/previous private server/i})).not.toBeInTheDocument();
});

it('hides settled prior actor suggestions immediately while the new actor is still loading',async()=>{
  fixture.suggest.mockResolvedValueOnce(suggestions('Actor A server'));
  const next=deferred<SearchSuggestionResponse>();
  fixture.suggest.mockReturnValueOnce(next.promise);
  const {rerender}=render(mount());
  fireEvent.focus(screen.getByRole('combobox'));
  expect(await screen.findByRole('option',{name:/actor A server/i})).toBeVisible();
  fixture.id='actor-B';
  rerender(mount());
  fireEvent.focus(screen.getByRole('combobox'));
  expect(screen.queryByRole('option',{name:/actor A server/i})).not.toBeInTheDocument();
  act(()=>next.resolve(suggestions('Actor B server')));
  expect(await screen.findByRole('option',{name:/actor B server/i})).toBeVisible();
});

it.each(['ArrowDown','ArrowUp'])('reopens dismissed suggestions with %s without editing the query or choosing a stale entry',async(key)=>{
  const data:SearchSuggestionResponse={...suggestions(''),query:'adire',normalizedQuery:'adire',recent:[],
    designs:{items:[{id:'design-fixture',type:'design',title:'Adire fixture design',href:'/collections/design-fixture',score:10}],total:1}};
  fixture.suggest.mockResolvedValue(data);
  render(mount());const input=screen.getByRole('combobox');
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'Adire'}});
  await waitFor(()=>expect(fixture.suggest.mock.calls.some(([args])=>args.q==='Adire')).toBe(true));
  expect(await screen.findByRole('option',{name:/Adire fixture design/i})).toBeVisible();
  fireEvent.keyDown(input,{key:'Escape'});
  expect(input).toHaveAttribute('aria-expanded','false');
  expect(screen.queryByRole('option',{name:/Adire fixture design/i})).not.toBeInTheDocument();
  const previous=fixture.suggest.mock.calls.length;
  fireEvent.keyDown(input,{key});
  expect(input).toHaveAttribute('aria-expanded','true');
  expect(input).toHaveValue('Adire');expect(input).not.toHaveAttribute('aria-activedescendant');
  await waitFor(()=>expect(fixture.suggest.mock.calls.length).toBeGreaterThan(previous));
  expect(await screen.findByRole('option',{name:/Adire fixture design/i})).toBeVisible();
  fireEvent.keyDown(input,{key:'ArrowDown'});
  expect(input).toHaveAttribute('aria-activedescendant');
});
