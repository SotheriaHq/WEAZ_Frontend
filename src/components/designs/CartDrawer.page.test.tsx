import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CartDrawer from './CartDrawer';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  dispatch: vi.fn(),
  state: {user:{profile:{id:'shopper',type:'REGULAR'}}, cart:{items:[] as unknown[], subtotal:0,totalQuantity:0,currency:'NGN',isLoading:false,error:null,isDrawerOpen:false,removedItemNotices:[],priceChangeNotices:[]}},
}));
vi.mock('react-redux', () => ({useDispatch:()=>mocks.dispatch, useSelector:(fn:(state:typeof mocks.state)=>unknown)=>fn(mocks.state)}));
vi.mock('@/features/cartSlice',()=>({
  closeCartDrawer:()=>({type:'close'}), fetchCart:()=>({type:'fetch'}), setCustomBagCount:(count:number)=>({type:'count',count}), clearCartNotices:()=>({type:'clear'}),
  updateCartItem:vi.fn(),removeFromCart:vi.fn(),
  selectCartItems:(s:typeof mocks.state)=>s.cart.items, selectCartSubtotal:(s:typeof mocks.state)=>s.cart.subtotal,
  selectCartTotalQuantity:(s:typeof mocks.state)=>s.cart.totalQuantity, selectCartCurrency:(s:typeof mocks.state)=>s.cart.currency,
  selectCartIsDrawerOpen:(s:typeof mocks.state)=>s.cart.isDrawerOpen, selectCartIsLoading:(s:typeof mocks.state)=>s.cart.isLoading,
  selectCartRemovedItemNotices:(s:typeof mocks.state)=>s.cart.removedItemNotices, selectCartPriceChangeNotices:(s:typeof mocks.state)=>s.cart.priceChangeNotices,
}));
vi.mock('@/api/CustomOrderApi',()=>({customOrdersBuyerApi:{listCheckoutBag:mocks.list}}));
vi.mock('@/components/auth/AuthRequiredPrompt',()=>({default:()=>null}));
vi.mock('@/components/icons/AruIcon',()=>({AruIconGlyph:()=>null}));
vi.mock('@/currency/PriceEstimate',()=>({ChargeCurrencyNotice:()=>null}));
vi.mock('@/components/custom-orders/QueueCheckoutDisclosure',()=>({QueuePriceDisclosure:()=>null}));
vi.mock('@/components/media/MediaRenderer',()=>({default:()=>null}));
vi.mock('@/hooks/useSignedFileUrl',()=>({default:()=>({loading:false})}));
vi.mock('@/components/ui/FrostedButton',()=>({FrostedButton:({children,onClick}:{children:React.ReactNode;onClick:()=>void})=><button type="button" onClick={onClick}>{children}</button>}));
vi.mock('@/lib/brandAccess',()=>({hasActiveBrandMembership:()=>false}));

const Path = () => <output data-testid="route">{useLocation().pathname}</output>;
beforeEach(()=>{vi.clearAllMocks();mocks.state.cart={items:[],subtotal:0,totalQuantity:0,currency:'NGN',isLoading:false,error:null,isDrawerOpen:false,removedItemNotices:[],priceChangeNotices:[]};});

describe('routed shopper bag',()=>{
  it('waits for custom lines instead of displaying a false empty bag',async()=>{
    let finish:(value:{items:unknown[]})=>void=()=>{};
    mocks.list.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    expect(screen.getByText('Loading your bag…')).toBeVisible();
    expect(screen.queryByText('Your bag is empty')).not.toBeInTheDocument();
    finish({items:[]});
    expect(await screen.findByText('Your bag is empty')).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
  });
  it('shows a retryable error instead of an empty bag after a failed read',async()=>{
    mocks.list.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({items:[]});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load all bag items');
    expect(screen.queryByText('Your bag is empty')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Retry'}));
    await waitFor(()=>expect(screen.getByText('Your bag is empty')).toBeVisible());
  });
  it('keeps the bag route until the shopper explicitly presses Checkout',async()=>{
    mocks.state.cart.items=[{id:'line',productId:'product',quantity:1,itemTotal:1000,product:{id:'product',name:'Coat',price:1000,effectivePrice:1000,isOnSale:false,sizes:[],colors:[],totalStock:5},brand:{id:'brand',name:'Atelier',currency:'NGN'}}];
    mocks.state.cart.subtotal=1000;
    mocks.state.cart.totalQuantity=1;
    mocks.list.mockResolvedValueOnce({items:[]});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    const checkout=screen.getByRole('button',{name:'Checkout'});
    await waitFor(()=>expect(checkout).toBeEnabled());
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
    fireEvent.click(checkout);
    expect(screen.getByTestId('route')).toHaveTextContent('/checkout');
  });
});
