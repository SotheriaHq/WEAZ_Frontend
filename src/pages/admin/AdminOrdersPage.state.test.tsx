import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customOrdersAdminApi } from '@/api/CustomOrderApi';
import AdminOrdersPage from './AdminOrdersPage';

vi.mock('@/hooks/useAdminPermissions',()=>({useAdminPermissions:()=>({isSuperAdmin:false,hasPermission:()=>false})}));
vi.mock('@/api/CustomOrderApi',()=>({customOrdersAdminApi:{list:vi.fn()}}));
vi.mock('@/api/AdminApi',()=>({adminOrdersApi:{list:vi.fn(),getById:vi.fn()},adminFinanceApi:{}}));
vi.mock('@/api/ConfigApi',()=>({configApi:{}}));
vi.mock('./AdminOrderQueueWorkspace',()=>({default:()=>null}));
vi.mock('@/components/custom-orders/CustomOrderQueue',()=>({QueueFacts:()=>null}));
vi.mock('@/components/messaging/OrderMessagesPanel',()=>({default:()=>null}));
vi.mock('@/components/ImageWithFallback',()=>({default:()=>null}));
vi.mock('sonner',()=>({toast:{error:vi.fn(),success:vi.fn()}}));

const list=vi.mocked(customOrdersAdminApi.list);
const entry=(id:string,title:string,amount=10,currency='NGN')=>({
  id,sourceTitle:title,brand:{name:'Synthetic Atelier'},buyer:{name:'Test buyer'},
  status:'ACCEPTED',paymentStatus:'PAID',buyerPriceSummary:{grandTotal:amount,currency},currency,
});
const initial={items:[entry('a','Order A'),entry('b','Order B'),entry('c','Order C'),entry('d','Order D')],total:4,attentionTotal:2};
const filtered={items:[entry('c','Order C'),entry('d','Order D')],total:2,attentionTotal:2};
const pending=()=>{let resolve!:(v:any)=>void,reject!:(e:unknown)=>void;const promise=new Promise<any>((r,j)=>{resolve=r;reject=j});return{promise,resolve,reject}};
const mount=()=>render(<MemoryRouter initialEntries={['/admin/orders?tab=custom']}><AdminOrdersPage/></MemoryRouter>);

describe('Admin custom-order queue request scope and truthful metrics',()=>{
  beforeEach(()=>vi.clearAllMocks());
  it('does not show initial fake zeros, previous four items or false matching counts while Needs Review two-item response is pending',async()=>{
    const first=pending(), next=pending();
    list.mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
    mount();
    expect(screen.getByRole('status')).toHaveTextContent('Loading custom-order queue');
    expect(screen.getAllByText('Loading…')).toHaveLength(4);
    expect(screen.queryByText('₦0.00')).not.toBeInTheDocument();
    await act(async()=>first.resolve(initial));
    expect(await screen.findByText('Order A')).toBeVisible();
    expect(screen.getByText(/4 matching orders/)).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:/🚩 Needs review/}));
    expect(screen.getByRole('status')).toHaveTextContent('Loading selected custom-order filters');
    expect(screen.queryByText('Order A')).not.toBeInTheDocument();
    expect(screen.queryByText(/4 needing review/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Loading…')).toHaveLength(4);
    await waitFor(()=>expect(list).toHaveBeenLastCalledWith(expect.objectContaining({attention:1})));
    await act(async()=>next.resolve(filtered));
    expect(await screen.findByText('Order C')).toBeVisible();
    expect(screen.queryByText('Order A')).not.toBeInTheDocument();
    expect(screen.getByText(/2 needing review/)).toBeVisible();
    expect(screen.getByText('PAID ORDERS ON PAGE')).toBeVisible();
    expect(screen.getByText('PAID VALUE ON PAGE')).toBeVisible();
  });
  it('shows explicit failure instead of old orders or false empty and permits retry',async()=>{
    const first=pending(), second=pending(), retry=pending();
    list.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockReturnValueOnce(retry.promise);
    mount();
    await act(async()=>first.resolve(initial));
    await screen.findByText('Order A');
    fireEvent.click(screen.getByRole('button',{name:/🚩 Needs review/}));
    await act(async()=>second.reject(new Error('failed')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load custom orders');
    expect(screen.queryByText('Order A')).not.toBeInTheDocument();
    expect(screen.queryByText('No custom orders currently need review.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Unavailable')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button',{name:'Retry custom orders'}));
    expect(screen.getByRole('status')).toHaveTextContent('Loading selected custom-order filters');
    await act(async()=>retry.resolve({items:[],total:0,attentionTotal:0}));
    expect(await screen.findByText('No custom orders currently need review.')).toBeVisible();
  });
  it('drops late filtered response after switching back to all orders',async()=>{
    const first=pending(), late=pending(), third=pending();
    list.mockReturnValueOnce(first.promise).mockReturnValueOnce(late.promise).mockReturnValueOnce(third.promise);
    mount();
    await act(async()=>first.resolve(initial));await screen.findByText('Order A');
    fireEvent.click(screen.getByRole('button',{name:/🚩 Needs review/}));
    await waitFor(()=>expect(list).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button',{name:/🚩 Needs review/}));
    await waitFor(()=>expect(list).toHaveBeenCalledTimes(3));
    await act(async()=>third.resolve(initial));
    expect(await screen.findByText('Order A')).toBeVisible();
    await act(async()=>late.resolve(filtered));
    expect(screen.getByText('Order A')).toBeVisible();
    expect(screen.getByText(/4 matching orders/)).toBeVisible();
    expect(screen.queryByText(/2 needing review/)).not.toBeInTheDocument();
  });
});
