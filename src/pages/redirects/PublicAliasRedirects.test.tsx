import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileAliasRedirect } from './PublicAliasRedirects';

const mock=vi.hoisted(()=>({loading:false,restoring:false,sessionUnconfirmed:false,viewer:null as string|null,scope:0,lookup:vi.fn(),retry:vi.fn()}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({loading:mock.loading,restoring:mock.restoring,sessionUnconfirmed:mock.sessionUnconfirmed,retrySession:mock.retry})}));
vi.mock('react-redux',()=>({useSelector:(select:(state:unknown)=>unknown)=>select({user:{profile:mock.viewer?{id:mock.viewer}:null}})}));
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>mock.scope,subscribeAccessToken:()=>()=>{}}));
vi.mock('@/api/PublicLinkApi',()=>({publicLinkApi:{resolveProfileByUsername:(username:string)=>mock.lookup(username)}}));

function Destination(){
  const location=useLocation();
  return <output>{location.pathname}{location.search}{location.hash}</output>;
}
function app(){
  return <MemoryRouter initialEntries={['/u/fixture?tab=About#anchor']}><Routes>
    <Route path="/u/:username" element={<ProfileAliasRedirect/>}/>
    <Route path="/profile/:id" element={<Destination/>}/>
  </Routes></MemoryRouter>;
}
const notFound={isAxiosError:true,response:{status:404}};

describe('public profile alias session readiness',()=>{
  beforeEach(()=>{mock.loading=false;mock.restoring=false;mock.sessionUnconfirmed=false;mock.viewer=null;mock.scope=0;mock.lookup.mockReset();mock.retry.mockReset();});
  it('waits for a cold signed-in session and resolves once with confirmed identity',async()=>{
    mock.loading=true;
    mock.lookup.mockResolvedValue({id:'fixture-owner'});
    const view=render(app());
    expect(screen.getByText('Opening profile...')).toBeVisible();
    expect(mock.lookup).not.toHaveBeenCalled();
    mock.viewer='fixture-owner';mock.scope=1;mock.loading=false;
    view.rerender(app());
    expect(await screen.findByText('/profile/fixture-owner?tab=About#anchor')).toBeVisible();
    expect(mock.lookup).toHaveBeenCalledExactlyOnceWith('fixture');
  });
  it('drops an old actor result when the same alias is opened through a new session',async()=>{
    mock.viewer='old-viewer';mock.scope=1;
    let resolve!:(value:{id:string})=>void;
    mock.lookup.mockImplementationOnce(()=>new Promise(r=>{resolve=r;})).mockRejectedValueOnce(notFound);
    const view=render(app());
    await waitFor(()=>expect(mock.lookup).toHaveBeenCalledTimes(1));
    mock.viewer='new-viewer';mock.scope=2;
    view.rerender(app());
    expect(await screen.findByText('Profile not found.')).toBeVisible();
    await act(async()=>{resolve({id:'private-old-profile'});});
    expect(screen.getByText('Profile not found.')).toBeVisible();
    expect(screen.queryByText(/private-old-profile/)).not.toBeInTheDocument();
  });
  it('preserves a genuine guest lookup and treats transport errors separately from a 404',async()=>{
    mock.lookup.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce({id:'public-fixture'});
    render(app());
    expect(await screen.findByText('Unable to open this profile right now.')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    expect(await screen.findByText('/profile/public-fixture?tab=About#anchor')).toBeVisible();
    expect(mock.lookup).toHaveBeenCalledTimes(2);
  });
  it('does not fall back to an anonymous lookup for an unconfirmed persisted session',()=>{
    mock.sessionUnconfirmed=true;
    render(app());
    expect(screen.getByText(/Unable to confirm your session/)).toBeVisible();
    expect(mock.lookup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    expect(mock.retry).toHaveBeenCalledTimes(1);
  });
});
