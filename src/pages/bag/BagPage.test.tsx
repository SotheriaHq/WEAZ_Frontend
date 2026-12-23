import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/components/SideBar';
import BagPage from './BagPage';

const mocks = vi.hoisted(() => ({
  state: { user: {profile: {id: 'shopper', type: 'REGULAR', role: 'User'} as {id:string;type:string;role:string} | null}, ui: {isSidebarOpen:false, viewportWidth:390}, notifications:{unreadCount:0}, cart:{totalQuantity:2,customBagCount:1}},
  dispatch: vi.fn(),
}));
vi.mock('react-redux', () => ({useDispatch:()=>mocks.dispatch,useSelector:(fn:(state: typeof mocks.state)=>unknown)=>fn(mocks.state)}));
vi.mock('@/hooks/useStoreSetupStatus', () => ({useStoreSetupStatus:()=>true}));
vi.mock('@/hooks/useMessagingUnreadCount', () => ({useMessagingUnreadCount:()=>({unreadCount:1})}));
vi.mock('@/lib/brandAccess', () => ({hasActiveBrandMembership:(user: {type?:string}|null)=>user?.type==='BRAND'}));
vi.mock('@/components/brand/BrandWordmark', () => ({default:()=>null}));
vi.mock('@/components/icons/AruIcon', () => ({AruIconGlyph:()=>null}));
vi.mock('@/components/navigation/IslandBottomNav', () => ({default:({items,onSelect}:{items:{label:string;path:string;badge?:number}[];onSelect:(item:unknown)=>void}) => <nav>{items.map(item=><button key={item.path} type="button" onClick={()=>onSelect(item)}>{item.label}{item.badge ? ' ('+item.badge+')' : ''}</button>)}</nav>}));
vi.mock('@/components/designs/CartDrawer', () => ({default:({pageMode}:{pageMode?:boolean})=><section aria-label={pageMode ? 'My Bag' : 'Drawer'}>Your Bag</section>}));
const originalWidth=window.innerWidth;
afterEach(()=>{Object.defineProperty(window,'innerWidth',{configurable:true,value:originalWidth});mocks.state.user.profile={id:'shopper',type:'REGULAR',role:'User'};vi.clearAllMocks();});
const Path = () => <output data-testid="path">{useLocation().pathname}</output>;

describe('mobile shopper Bag navigation',()=>{
  it('replaces Subs with one Bag link and routes to the actual bag URL, keeping Messages',()=>{
    Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
    render(<MemoryRouter initialEntries={['/profile']}><Sidebar/><Path/></MemoryRouter>);
    expect(screen.queryByRole('button',{name:/subs/i})).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:/messages/i})).toBeInTheDocument();
    const bag=screen.getByRole('button',{name:/bag/i});
    fireEvent.click(bag);
    expect(screen.getByTestId('path')).toHaveTextContent('/bag');
  });
  it('renders normal bag content on its own page for shoppers, without opening checkout',()=>{
    render(<MemoryRouter initialEntries={['/bag']}><BagPage/></MemoryRouter>);
    expect(screen.getByRole('region',{name:'My Bag'})).toBeVisible();
    expect(screen.queryByText('Checkout')).not.toBeInTheDocument();
  });
  it('leaves Bag and subscriptions out for guests and brands',()=>{
    Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
    mocks.state.user.profile=null;
    const guest=render(<MemoryRouter><Sidebar/></MemoryRouter>);
    expect(screen.queryByRole('button',{name:/bag|subs/i})).not.toBeInTheDocument();
    guest.unmount();
    mocks.state.user.profile={id:'brand',type:'BRAND',role:'User'};
    render(<MemoryRouter initialEntries={['/bag']}><Sidebar/><BagPage/></MemoryRouter>);
    expect(screen.queryByRole('button',{name:/bag|subs/i})).not.toBeInTheDocument();
    expect(screen.queryByRole('region',{name:'My Bag'})).not.toBeInTheDocument();
    expect(screen.getByText('Bag is available to shopper accounts.')).toBeVisible();
  });
});
