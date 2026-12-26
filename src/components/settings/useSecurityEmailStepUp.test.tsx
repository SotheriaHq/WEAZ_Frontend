import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isProtectedSecurityEmail, useSecurityEmailStepUp } from './useSecurityEmailStepUp';

const fixture=vi.hoisted(()=>({identity:'actor:session:1:User' as string|null,scope:1,result:vi.fn()}));
vi.mock('@/api/httpClient',()=>({getApiSecurityIdentity:()=>fixture.identity,getApiSessionScope:()=>fixture.scope}));
vi.mock('@/components/ui/Modal',()=>({default:({open,children}:{open:boolean;children:React.ReactNode})=>open?<div role="dialog">{children}</div>:null}));
vi.mock('sonner',()=>({toast:{error:vi.fn()}}));
function Harness({actor='actor'}:{actor?:string}) {
  const stepUp=useSecurityEmailStepUp(actor);
  return <><button type="button" onClick={()=>void stepUp.request().then(fixture.result)}>Disable</button>{stepUp.dialog}</>;
}
describe('security alert confirmation',()=>{
  beforeEach(()=>{fixture.identity='actor:session:1:User';fixture.scope=1;fixture.result.mockReset();});
  it.each(['auth.signin.new_device','auth.password.changed','auth.email.changed','auth.two_factor.disabled'])('treats %s as protected even on a stale settings response',key=>expect(isProtectedSecurityEmail(key,[])).toBe(true));
  it('keeps ordinary social email separate',()=>expect(isProtectedSecurityEmail('notification.THREAD',[])).toBe(false));
  it('does not resolve proof until a masked password is submitted',async()=>{
    render(<Harness/>);
    fireEvent.click(screen.getByRole('button',{name:'Disable'}));
    const input=screen.getByLabelText('Current password');
    expect(input).toHaveAttribute('type','password');
    expect(fixture.result).not.toHaveBeenCalled();
    fireEvent.change(input,{target:{value:'synthetic-password'}});
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Confirm change'})));
    expect(fixture.result).toHaveBeenCalledWith({payload:{complianceAcknowledged:true,stepUpPassword:'synthetic-password'},config:{_securityIdentity:'actor:session:1:User',_authScope:1}});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('cancels without a proof when the account switches while the dialog is open',async()=>{
    const view=render(<Harness/>);
    fireEvent.click(screen.getByRole('button',{name:'Disable'}));
    fireEvent.change(screen.getByLabelText('Current password'),{target:{value:'synthetic-password'}});
    fixture.identity='other:session:1:User';fixture.scope++;
    await act(async()=>view.rerender(<Harness actor="other"/>));
    expect(fixture.result).toHaveBeenCalledWith(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('does not supply proof for a changed session generation',async()=>{
    render(<Harness/>);
    fireEvent.click(screen.getByRole('button',{name:'Disable'}));
    fireEvent.change(screen.getByLabelText('Current password'),{target:{value:'synthetic-password'}});
    fixture.scope++;
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Confirm change'})));
    expect(fixture.result).toHaveBeenCalledWith(null);
  });
});
