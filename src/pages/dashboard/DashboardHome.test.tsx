import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DashboardHome from './DashboardHome';
import navbarSource from '@/components/Navbar.tsx?raw';
import { brandApi } from '@/api/BrandApi';

vi.mock('@/api/BrandApi', () => ({brandApi:{getDashboardOverview:vi.fn()}}));
vi.mock('@/api/StoreApi', () => ({getStoreStatus:vi.fn().mockImplementation(async ({expectedBrandId})=>({brandId:expectedBrandId}))}));
vi.mock('@/api/collectionUploads', () => ({getDraftExpiryStats:vi.fn().mockResolvedValue(null)}));
vi.mock('@/hooks/useEmbeddedSurface', () => ({useEmbeddedSurface:()=>'mobile-app'}));
vi.mock('@/components/collections/DraftExpiryComponents', () => ({DraftExpiryStats:()=>null}));

const actions = Array.from({length:40},(_,i)=>({type:'ORDER_PENDING',title:`Action ${i+1}`,description:`Review order ${i+1}`,link:`/orders?id=${i+1}`}));
function mount() {
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const store=configureStore({reducer:{user:()=>({profile:{id:'actor-id',type:'BRAND',activeBrandId:'brand-id',brandMemberships:[{brandId:'brand-id',status:'ACTIVE',role:'OWNER',isOwner:true}]}})}});
  return render(<Provider store={store}><QueryClientProvider client={client}><MemoryRouter><DashboardHome/></MemoryRouter></QueryClientProvider></Provider>);
}

describe('Studio overview truthful compact presentation',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();
    Object.defineProperty(window,'matchMedia',{configurable:true,value:vi.fn().mockImplementation((query:string)=>({matches:false,media:query,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn(),dispatchEvent:vi.fn()}))});
    vi.mocked(brandApi.getDashboardOverview).mockImplementation(async (_brand,range)=>({range,currency:'NGN',kpis:{totalRevenue:300,totalOrders:6,paidOrders:3,paidAmountCount:3,avgOrderValue:100,patches:0,activeProducts:2},actionRequired:actions}));
  });
  it('retains every returned priority action in a bounded independent scroll region and removes sample trends',async()=>{
    mount();
    await screen.findByText('₦300.00');
    const region=screen.getByRole('region',{name:'Action Required'});
    expect(region.className).toContain('overflow-y-auto');
    expect(region.className).toContain('max-h-');
    expect(region.className).toContain('overscroll-y-contain');
    expect(region).toHaveAttribute('tabindex','0');
    expect(region.querySelectorAll('a')).toHaveLength(40);
    expect(screen.getByText('Action 40')).toBeVisible();
    expect(screen.getByText('Priority list · 40 shown')).toBeVisible();
    for(const fake of ['+12%','-0.4%','+5%','+89 this week','Avg. 5.2/day','3 low stock','vs last month']) expect(screen.queryByText(fake)).not.toBeInTheDocument();
    expect(screen.getByText('Store health information is unavailable.')).toBeVisible();
    expect(screen.queryByRole('button',{name:'Style a Look'})).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Add Product'})).toBeVisible();
    expect(screen.getByRole('button',{name:'Create Collection'})).toBeVisible();
    expect(screen.getByText('Draft expiry information unavailable.')).toBeVisible();
  });
  it('never paints another brand’s revenue while a new canonical workspace loads', async () => {
    const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
    const member = (brandId:string) => ({brandId, status:'ACTIVE', role:'OWNER', isOwner:true});
    const actor = (activeBrandId:string) => ({id:'actor-id', type:'BRAND', activeBrandId, brandMemberships:[member('brand-a'),member('brand-b')]});
    const store = configureStore({reducer:{user:(state={profile:actor('brand-a')}, action:{type:string})=>action.type==='SWITCH'?{profile:actor('brand-b')}:state}});
    let resolveB: (value:any)=>void = () => {};
    vi.mocked(brandApi.getDashboardOverview).mockImplementation((_id,range) => _id === 'brand-a' ? Promise.resolve({range,currency:'NGN',kpis:{totalRevenue:731, totalOrders:1,paidOrders:1,paidAmountCount:1},actionRequired:[]}) : new Promise(resolve => {resolveB=resolve;}));
    render(<Provider store={store}><QueryClientProvider client={client}><MemoryRouter><DashboardHome/></MemoryRouter></QueryClientProvider></Provider>);
    expect(await screen.findByText('₦731.00')).toBeVisible();
    store.dispatch({type:'SWITCH'});
    await waitFor(()=>expect(brandApi.getDashboardOverview).toHaveBeenCalledWith('brand-b','30d'));
    expect(screen.queryByText('₦731.00')).not.toBeInTheDocument();
    resolveB({range:'30d',currency:'NGN',kpis:{totalRevenue:982,totalOrders:1,paidOrders:1,paidAmountCount:1},actionRequired:[]});
    expect(await screen.findByText('₦982.00')).toBeVisible();
    expect(client.getQueryData(['dashboard','home','actor-id','brand-a','30d'])).toBeDefined();
    expect(client.getQueryData(['dashboard','home','actor-id','brand-b','30d'])).toBeDefined();
  });
  it('collapses standalone notifications only in Studio with an accessible unread route',()=>{
    expect(navbarSource).toContain('user && !secondaryPageTitle && !hideStandaloneNotifications');
    expect(navbarSource).toContain('(collapseNotificationsIntoProfile && isMobileViewport) || isStudioProfileMenu');
    expect(navbarSource).toContain('notificationsInProfile && <NotificationCountSlot count={unreadCount}');
    expect(navbarSource).toContain("Notifications <NotificationCountSlot count={unreadCount}");
    expect(navbarSource).toContain('goToNotifications();');
  });
  it('uses supported date menu options, applies an actual request, and never offers a mislabelled Today',async()=>{
    mount();
    await screen.findByText('₦300.00');
    expect(brandApi.getDashboardOverview).toHaveBeenCalledWith('brand-id','30d');
    fireEvent.click(screen.getByRole('button',{name:'Choose overview period, Last 30 days'}));
    expect(await screen.findByRole('menuitemradio',{name:'Year to date'})).toBeVisible();
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio',{name:'Year to date'}));
    await waitFor(()=>expect(brandApi.getDashboardOverview).toHaveBeenCalledWith('brand-id','ytd'));
    expect(await screen.findByRole('button',{name:'Choose overview period, Year to date'})).toBeVisible();
    expect(await screen.findByText('₦300.00')).toBeVisible();
  });
  it('renders authoritative current Reviews and keeps the cohort clear across sales periods',async()=>{
    vi.mocked(brandApi.getDashboardOverview).mockImplementation(async (_brand,range)=>({
      range,currency:'NGN',kpis:{totalRevenue:300,totalOrders:6,paidOrders:3,paidAmountCount:3,reviewCount:2,reviewScore:4.5},actionRequired:[],
    }));
    mount();
    expect(await screen.findByText('4.5 / 5.0')).toBeVisible();
    expect(screen.getByText('2 current reviews (all time)')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Choose overview period, Last 30 days'}));
    fireEvent.click(await screen.findByRole('menuitemradio',{name:'Year to date'}));
    await waitFor(()=>expect(brandApi.getDashboardOverview).toHaveBeenCalledWith('brand-id','ytd'));
    expect(await screen.findByText('4.5 / 5.0')).toBeVisible();
    expect(screen.getByText('2 current reviews (all time)')).toBeVisible();
  });
});
