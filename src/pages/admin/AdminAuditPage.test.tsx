import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAuditPage from './AdminAuditPage';

const { list } = vi.hoisted(() => ({list:vi.fn()}));
vi.mock('@/api/AdminApi',()=>({adminAuditApi:{list}}));
vi.mock('@/components/admin/AdminBreadcrumb',()=>({default:()=>null}));
const row={id:'log-1',actorUserId:'fixture-admin',action:'ADMIN_DISPUTE_RESOLVE',targetType:'Order',targetId:'67789266-0000-4000-8000-000000000001',createdAt:'2026-12-01T00:00:00Z'};
const result=(items:unknown[])=>({data:{statusCode:200,data:{items}}});

describe('Audit Log free search',()=>{
  beforeEach(()=>{
    vi.clearAllMocks(); vi.stubGlobal('IntersectionObserver',class { observe(){} disconnect(){} unobserve(){} });
    list.mockImplementation(({q})=>q==='invalid fixture'?Promise.reject({response:{status:400,data:{message:'Validation failed (enum string is expected)'}}}):Promise.resolve(result(q==='missing'?[]:[row])));
  });
  afterEach(()=>{cleanup();vi.unstubAllGlobals();});
  it('sends ordinary words and displayed references as free-text q, not enum action; empty is clear',async()=>{
    render(<MemoryRouter><AdminAuditPage/></MemoryRouter>);
    await screen.findByText('Dispute Resolved');
    const search=screen.getByLabelText('Search audit logs');
    for(const q of ['dispute','Dispute Resolved','ADMIN_DISPUTE_RESOLVE','67789266','missing']){
      fireEvent.change(search,{target:{value:q}});
      await waitFor(()=>expect(list).toHaveBeenLastCalledWith({q,limit:'30'}));
      if(q==='missing') await screen.findByText('No audit logs found');
    }
    fireEvent.click(screen.getByRole('button',{name:'Clear filter'}));
    await waitFor(()=>expect(list).toHaveBeenLastCalledWith({limit:'30'}));
    await screen.findByText('Dispute Resolved');
    expect(list.mock.calls.every(([query])=>!('action' in query))).toBe(true);
  });
  it('names the staff member and the item when the server sends them, and says so when it does not',async()=>{
    list.mockResolvedValue(result([{...row,id:'log-2',actor:{email:'a@example.test',firstName:'Fixture',lastName:'Person'},targetLabel:'Fixture Kaftan'},row]));
    render(<MemoryRouter><AdminAuditPage/></MemoryRouter>);
    expect(await screen.findByText('Fixture Person')).toBeInTheDocument();
    expect(screen.getByText(/Fixture Kaftan/)).toBeInTheDocument();
    expect(screen.getByText('Staff member fixture-')).toBeInTheDocument();
  });
  it('shows a short local error and suppresses stale results or raw enum details',async()=>{
    render(<MemoryRouter><AdminAuditPage/></MemoryRouter>);
    await screen.findByText('Dispute Resolved');
    fireEvent.change(screen.getByLabelText('Search audit logs'),{target:{value:'invalid fixture'}});
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Check your search and try again.'));
    expect(screen.queryByText(/Validation failed|enum string/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Dispute Resolved')).not.toBeInTheDocument();
  });
});
