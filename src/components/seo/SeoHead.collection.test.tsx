import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SeoHead from './SeoHead';

const fixture=vi.hoisted(()=>({ loading:false, restoring:false, sessionUnconfirmed:false, scope:0, listeners:new Set<()=>void>(), resolve:vi.fn() }));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>fixture}));
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>fixture.scope,subscribeAccessToken:(listener:()=>void)=>{fixture.listeners.add(listener);return()=>fixture.listeners.delete(listener);}}));
vi.mock('@/api/SeoApi',()=>({SeoApi:{resolvePageMeta:fixture.resolve}}));
vi.mock('@/observability/analytics',()=>({trackPageView:vi.fn()}));

function metadata(title:string) {
  return {title,description:'Public collection',robots:'noindex,nofollow',canonicalUrl:'https://weaz.me/collections/public',
    og:{title,description:'Public collection',type:'website',url:'https://weaz.me/collections/public'},
    twitter:{card:'summary',title,description:'Public collection'},httpStatus:200};
}
const robots=()=>document.head.querySelector('meta[name="robots"]')?.getAttribute('content');
function Harness(){
  const navigate=useNavigate();
  return <><SeoHead/><button onClick={()=>navigate('/collections/private')}>Private collection</button><button onClick={()=>navigate('/collections/create')}>Create collection</button></>;
}
const route=()=> <MemoryRouter initialEntries={['/collections/public']}><Harness/></MemoryRouter>;
describe('collection title resolves only for the current confirmed public route',()=>{
  beforeEach(()=>{fixture.loading=false;fixture.restoring=false;fixture.sessionUnconfirmed=false;fixture.scope=0;fixture.resolve.mockReset();document.title='Previous title';});
  afterEach(()=>cleanup());
  it('waits through cold session restoration and then applies exact public metadata while retaining noindex',async()=>{
    fixture.loading=true;fixture.restoring=true;
    fixture.resolve.mockResolvedValue(metadata('Fixture Public Capsule | ARU'));
    const view=render(route());
    expect(document.title).toBe('ARU');expect(robots()).toBe('noindex,nofollow');
    expect(fixture.resolve).not.toHaveBeenCalled();
    fixture.loading=false;fixture.restoring=false;fixture.scope++;
    view.rerender(route());
    await waitFor(()=>expect(document.title).toBe('Fixture Public Capsule | ARU'));
    expect(fixture.resolve).toHaveBeenCalledWith('/collections/public');
    expect(robots()).toBe('noindex,nofollow');
  });
  it('never overwrites a private not-found title with an old public route resolution',async()=>{
    let finish!:(value:unknown)=>void;
    fixture.resolve.mockImplementationOnce(()=>new Promise(done=>{finish=done;}))
      .mockRejectedValueOnce({isAxiosError:true,response:{status:404}});
    render(route());await waitFor(()=>expect(fixture.resolve).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button',{name:'Private collection'}));
    await waitFor(()=>expect(document.title).toBe('Not Found | ARU'));
    await act(async()=>{finish(metadata('Stale Public Capsule | ARU'));});
    expect(document.title).toBe('Not Found | ARU');expect(robots()).toBe('noindex,nofollow');
  });
  it('rechecks the same collection after request scope changes and drops a late old scope',async()=>{
    let finish!:(value:unknown)=>void;
    fixture.resolve.mockImplementationOnce(()=>new Promise(done=>{finish=done;})).mockResolvedValueOnce(metadata('Current Capsule | ARU'));
    const view=render(route());await waitFor(()=>expect(fixture.resolve).toHaveBeenCalledTimes(1));
    fixture.scope++;view.rerender(route());
    await waitFor(()=>expect(document.title).toBe('Current Capsule | ARU'));
    await act(async()=>{finish(metadata('Old scope | ARU'));});
    expect(document.title).toBe('Current Capsule | ARU');
  });
  it('keeps unconfirmed and explicitly private routes generic, noindex, and does not request metadata',async()=>{
    fixture.sessionUnconfirmed=true;
    render(route());expect(document.title).toBe('ARU');expect(robots()).toBe('noindex,nofollow');
    fireEvent.click(screen.getByRole('button',{name:'Create collection'}));
    expect(fixture.resolve).not.toHaveBeenCalled();expect(robots()).toBe('noindex,nofollow');
  });
});
