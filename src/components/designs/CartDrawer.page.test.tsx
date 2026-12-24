import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
vi.mock('@/components/custom-orders/CustomOrderQueue',()=>({QueueFacts:()=>null}));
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
  it('keeps multiple custom rows compact while independently opening each exact breakdown and policy',async()=>{
    const lines = ['SIT Refund QA – Midnight Plum Bronze Ceremony Set','Another very long custom design title'].map((sourceTitle,i)=>({
      sessionId:'fixture-'+i, sourceTitle, sourceBrandName:'Fixture Atelier', measurementCount:5, rushSelected:i===1,
      buyerPriceSummary:{grandTotal:105000,subtotal:101000,queueJumpFee:0,vatAmount:0,shippingFee:4000,currency:'NGN'},
      priceLockExpiresAt:'2099-01-01T00:00:00Z', canProceedToPayment:true, isPriceLockExpired:false,
    }));
    mocks.list.mockResolvedValueOnce({items:lines});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    const openCard=await screen.findByRole('button',{name:'Open '+lines[0].sourceTitle});
    expect(openCard).toHaveTextContent(lines[0].sourceTitle);
    expect(openCard).toHaveTextContent('₦105,000');
    const disclosures=screen.getAllByText('View price and policy details');
    expect(disclosures).toHaveLength(2);
    const first=disclosures[0].closest('details')!;
    const second=disclosures[1].closest('details')!;
    expect(first).not.toHaveAttribute('open');
    expect(second).not.toHaveAttribute('open');
    fireEvent.click(disclosures[0]);
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
    expect(within(first).getByText('VAT').nextElementSibling).toHaveTextContent('₦0.00');
    expect(within(first).getByText('Paid queue jump').nextElementSibling).toHaveTextContent('₦0.00');
    expect(second).not.toHaveAttribute('open');
    expect(screen.getByRole('button',{name:'Remove '+lines[0].sourceTitle})).toBeEnabled();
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
