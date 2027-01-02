import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminMessagingPage from './AdminMessagingPage';

const api=vi.hoisted(()=>({
  getAdminInbox:vi.fn(),getAdminThread:vi.fn(),getAdminThreadMessages:vi.fn(),
  adminHideMessage:vi.fn(),adminRedactMessage:vi.fn(),adminBulkHideMessages:vi.fn(),
  adminBulkRedactMessages:vi.fn(),adminReopenThread:vi.fn(),adminSendSystemMessage:vi.fn(),
  adminRestoreMessage:vi.fn(),
}));
vi.mock('@/api/MessagingApi',()=>({messagingApi:api}));
vi.mock('@/hooks/useAdminPermissions',()=>({useAdminPermissions:()=>({isSuperAdmin:false,hasPermission:()=>false})}));
vi.mock('@/components/messaging/MessageBubble',()=>({default:()=>null,formatDate:()=>''}));
vi.mock('@/components/loaders/MuseLoader',()=>({MuseLoader:()=>null}));

const fixtures=[
 {threadId:'fixture-1',contextType:'STANDARD_ORDER',status:'OPEN',title:'Standard fixture',subtitle:'Standard preview',participants:[{id:'one',firstName:'Fixture',role:'SHOPPER'}],createdAt:'2026-12-01T10:00:00Z'},
 {threadId:'fixture-2',contextType:'CUSTOM_ORDER',status:'READ_ONLY',title:'Custom fixture',subtitle:'Custom preview',participants:[{id:'two',firstName:'Test',role:'SHOPPER'}],createdAt:'2026-12-01T10:00:00Z'},
 {threadId:'fixture-3',contextType:'INQUIRY',status:'ARCHIVED',title:'Inquiry fixture',subtitle:'Inquiry preview',participants:[{id:'three',firstName:'Synthetic',role:'SHOPPER'}],createdAt:'2026-12-01T10:00:00Z'},
];
describe('Admin Chat Management neutral context filters',()=>{
 beforeEach(()=>{
  vi.clearAllMocks();
  api.getAdminInbox.mockImplementation(async({contextType}:{contextType:string})=>({items:contextType==='all'?fixtures:fixtures.filter(f=>f.contextType===contextType),hasNextPage:false,endCursor:null}));
 });
 it('retains exact server filter identity, selected semantics, status colors and no write or thread read',async()=>{
  render(<MemoryRouter><AdminMessagingPage/></MemoryRouter>);
  await screen.findByText('Standard fixture');
  const all=screen.getByRole('button',{name:'All'}), orders=screen.getByRole('button',{name:'📦 Orders'}),custom=screen.getByRole('button',{name:'🎨 Custom'}),inquiry=screen.getByRole('button',{name:'💬 Inquiry'});
  const assertSelected=(selected:HTMLElement,others:HTMLElement[])=>{
    expect(selected).toHaveAttribute('aria-pressed','true');
    expect(selected).toHaveClass('bg-[color:var(--text-primary)]','text-[color:var(--surface-primary)]');
    expect(selected).not.toHaveClass('bg-purple-600','text-white');
    for(const other of others){expect(other).toHaveAttribute('aria-pressed','false');expect(other).not.toHaveClass('bg-[color:var(--text-primary)]');}
  };
  assertSelected(all,[orders,custom,inquiry]);
  expect(screen.getByText('OPEN',{exact:true})).toHaveClass('bg-emerald-500/10');
  expect(screen.getByText('READ_ONLY',{exact:true})).toHaveClass('bg-amber-500/10');
  expect(screen.getByText('ARCHIVED',{exact:true})).toHaveClass('bg-gray-500/10');
  for(const [button,context,title] of [[orders,'STANDARD_ORDER','Standard fixture'],[custom,'CUSTOM_ORDER','Custom fixture'],[inquiry,'INQUIRY','Inquiry fixture']] as const){
    fireEvent.click(button);
    await waitFor(()=>expect(api.getAdminInbox).toHaveBeenLastCalledWith({limit:25,contextType:context,q:undefined}));
    await screen.findByText(title);
    assertSelected(button,[all,orders,custom,inquiry].filter(x=>x!==button));
    for(const fixture of fixtures.filter(f=>f.title!==title))expect(screen.queryByText(fixture.title)).not.toBeInTheDocument();
  }
  fireEvent.click(all);await screen.findByText('Standard fixture');assertSelected(all,[orders,custom,inquiry]);
  expect(screen.getByText('Custom fixture')).toBeInTheDocument();
  expect(api.getAdminInbox).toHaveBeenLastCalledWith({limit:25,contextType:'all',q:undefined});
  for(const [name,call] of Object.entries(api))if(name!=='getAdminInbox')expect(call).not.toHaveBeenCalled();
 });
});
