import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import { useBoundSecurityAuthority } from './useBoundSecurityAuthority';
const f=vi.hoisted(()=>({identity:null as string|null,listeners:new Set<()=>void>(),refresh:vi.fn()}));
vi.mock('@/api/httpClient',()=>({getApiSecurityIdentity:()=>f.identity,subscribeAccessToken:(cb:()=>void)=>{f.listeners.add(cb);return()=>f.listeners.delete(cb);},refreshAccessToken:f.refresh}));
const publish=(identity:string|null)=>{f.identity=identity;f.listeners.forEach(cb=>cb());};
function Panel({actor='actor'}:{actor?:string}) {const value=useBoundSecurityAuthority(actor);return <><span>{value.identity??(value.pending?'checking':'unconfirmed')}</span><button onClick={value.retry}>Retry</button></>;}
describe('read-only security panel session authority',()=>{
  beforeEach(()=>{f.identity=null;f.refresh.mockReset().mockResolvedValue(null);});
  it('restores a missing bearer through the cookie flow before admitting reads',async()=>{
    f.refresh.mockImplementationOnce(async()=>{publish('actor:session:1:User');return 'fixture-token';});
    render(<Panel/>);
    expect(await screen.findByText('actor:session:1:User')).toBeVisible();
    expect(f.refresh).toHaveBeenCalledOnce();
  });
  it('does not admit a mismatched account and does not refresh over its existing identity',async()=>{
    f.identity='other:session:1:User';
    render(<Panel/>);
    expect(screen.getByText('unconfirmed')).toBeVisible();
    expect(f.refresh).not.toHaveBeenCalled();
  });
  it('allows a failed restoration to retry without changing account authority',async()=>{
    f.refresh.mockResolvedValueOnce(null).mockImplementationOnce(async()=>{publish('actor:session:1:User');return 'fixture-token';});
    render(<Panel/>);
    expect(await screen.findByText('unconfirmed')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Retry'}));
    await waitFor(()=>expect(screen.getByText('actor:session:1:User')).toBeVisible());
    expect(f.refresh).toHaveBeenCalledTimes(2);
  });
  it('never adopts a late restoration of a different account',async()=>{
    let resolve!:()=>void;f.refresh.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));
    const view=render(<Panel/>);expect(screen.getByText('checking')).toBeVisible();
    view.rerender(<Panel actor="other"/>);
    await act(async()=>{publish('actor:session:1:User');resolve();});
    expect(screen.getByText('unconfirmed')).toBeVisible();
  });
});
