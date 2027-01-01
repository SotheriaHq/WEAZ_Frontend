import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CartDrawer from './CartDrawer';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  dispatch: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  state: {user:{profile:{id:'shopper',type:'REGULAR'}}, cart:{items:[] as unknown[], subtotal:0,totalQuantity:0,currency:'NGN',isLoading:false,error:null,isDrawerOpen:false,removedItemNotices:[],priceChangeNotices:[]}},
}));
vi.mock('react-redux', () => ({useDispatch:()=>mocks.dispatch, useSelector:(fn:(state:typeof mocks.state)=>unknown)=>fn(mocks.state)}));
vi.mock('@/features/cartSlice',()=>({
  closeCartDrawer:()=>({type:'close'}), fetchCart:()=>({type:'fetch'}), setCustomBagCount:(count:number)=>({type:'count',count}), clearCartNotices:()=>({type:'clear'}),
  updateCartItem:mocks.update,removeFromCart:mocks.remove,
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
  it.each([true, false])('renders regular labels and bold theme monetary and quantity figures on the real Bag panel (pageMode=%s)', async (pageMode) => {
    const line={id:'synthetic-sale',productId:'product',quantity:2,itemTotal:20000,
      product:{id:'product',name:'Synthetic sale coat',price:12000,salePrice:10000,effectivePrice:10000,isOnSale:true,sizes:[],colors:[],totalStock:5},
      brand:{id:'brand',name:'Synthetic Atelier',currency:'NGN'}};
    Object.assign(mocks.state.cart,{items:[line],subtotal:20000,totalQuantity:2,isDrawerOpen:!pageMode});
    mocks.list.mockResolvedValue({items:[{
      sessionId:'synthetic-custom',sourceTitle:'Synthetic custom garment',sourceBrandName:'Synthetic Atelier',
      measurementCount:4,buyerPriceSummary:{grandTotal:105000,subtotal:105000,queueJumpFee:0,vatAmount:0,shippingFee:0,currency:'NGN'},
      priceLockExpiresAt:'2099-01-01T00:00:00Z',canProceedToPayment:true,isPriceLockExpired:false,
    }]});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode={pageMode}/><Path/></MemoryRouter>);
    await screen.findByRole('button',{name:'Open Synthetic custom garment'});
    const summary=within(screen.getByText('Total',{exact:true}).parentElement!.parentElement!);
    for (const [label,amount] of [['Store items','₦20,000'],['Custom requests','₦105,000'],['Total','₦125,000']]) {
      const caption=summary.getByText(label,{exact:true});
      expect(caption).not.toHaveClass('font-bold','aru-price-current');
      expect(caption).not.toHaveClass('font-semibold');
      expect(caption.nextElementSibling).toHaveTextContent(amount);
      expect(caption.nextElementSibling).toHaveClass('font-bold','aru-price-current','tabular-nums');
    }
    const quantity=screen.getByRole('button',{name:'Decrease quantity for Synthetic sale coat'}).nextElementSibling!;
    expect(quantity).toHaveTextContent('2');
    expect(quantity).toHaveClass('font-bold','aru-price-current','tabular-nums');
    const oldPrice=screen.getByText('₦24,000',{exact:true});
    expect(oldPrice).toHaveClass('aru-price-former');
    expect(oldPrice).not.toHaveClass('aru-price-current');
    const custom=screen.getByRole('button',{name:'Open Synthetic custom garment'});
    expect(within(custom).getByText('1',{exact:true})).toHaveClass('font-bold','aru-price-current');
    expect(within(custom).getByText('₦105,000',{exact:true})).toHaveClass('font-bold','aru-price-current');
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  const expiredCustom = {
    sessionId:'expired-custom',sourceTitle:'Synthetic expired custom garment',sourceBrandName:'Synthetic Atelier',
    measurementCount:4,buyerPriceSummary:{grandTotal:105000,subtotal:105000,queueJumpFee:0,vatAmount:0,shippingFee:0,currency:'NGN'},
    priceLockExpiresAt:'2000-01-01T00:00:00Z',canProceedToPayment:false,isPriceLockExpired:true,canRelockPrice:true,
  };
  it.each([true,false])('blocks Checkout for only expired requests, retaining explicit refresh (pageMode=%s)', async (pageMode) => {
    mocks.state.cart.isDrawerOpen=!pageMode;
    mocks.list.mockResolvedValue({items:[expiredCustom]});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode={pageMode}/><Path/></MemoryRouter>);
    await screen.findByRole('button',{name:'Open Synthetic expired custom garment'});
    expect(screen.getByText(/Refresh its price to pay for it at checkout/)).toBeVisible();
    expect(screen.getByRole('button',{name:'Refresh price'})).toBeEnabled();
    const checkout=screen.getByRole('button',{name:'Checkout'});
    expect(checkout).toBeDisabled();
    fireEvent.click(checkout);
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
    expect(screen.queryByText('Loading checkout…')).not.toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it('allows checkout with another current custom request while retaining expired request', async () => {
    const current={...expiredCustom,sessionId:'current-custom',sourceTitle:'Synthetic current garment',
      priceLockExpiresAt:'2099-01-01T00:00:00Z',canProceedToPayment:true,isPriceLockExpired:false,canRelockPrice:false};
    mocks.list.mockResolvedValue({items:[expiredCustom,current]});
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    // Each custom row is mounted with opacity 0 before its staggered
    // entrance animation. Wait for both genuine visible rows, not just DOM presence.
    await waitFor(() => {
      expect(screen.getByRole('button',{name:'Open Synthetic current garment'})).toBeVisible();
      expect(screen.getByRole('button',{name:'Open Synthetic expired custom garment'})).toBeVisible();
      expect(screen.getByRole('button',{name:'Refresh price'})).toBeVisible();
    });
    expect(screen.getByRole('button',{name:'Refresh price'})).toBeEnabled();
    const checkout=screen.getByRole('button',{name:'Checkout'});
    expect(checkout).toBeEnabled();
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
    fireEvent.click(checkout);
    expect(screen.getByTestId('route')).toHaveTextContent('/checkout');
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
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

  it('keeps a quantity above the authoritative stock limit until explicit adjustment and blocks checkout', async () => {
    const line={id:'stock-line',productId:'product',quantity:3,maxQuantity:1,itemTotal:3000,product:{id:'product',name:'Coat',price:1000,effectivePrice:1000,isOnSale:false,sizes:[],colors:[],totalStock:51},brand:{id:'brand',name:'Atelier',currency:'NGN'}};
    mocks.state.cart.items=[line];
    mocks.state.cart.subtotal=3000;
    mocks.state.cart.totalQuantity=3;
    mocks.list.mockResolvedValue({items:[]});
    mocks.update.mockImplementation(payload=>({type:'update',payload}));
    mocks.dispatch.mockImplementation(action=>action?.type==='update'?{unwrap:async()=>{line.quantity=1;line.itemTotal=1000;mocks.state.cart.totalQuantity=1;mocks.state.cart.subtotal=1000;}}:undefined);
    const tree=<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>;
    const mounted=render(tree);
    await waitFor(()=>expect(screen.getByText('Only 1 available for this selection.')).toBeVisible());
    expect(screen.getByRole('button',{name:'Checkout'})).toBeDisabled();
    expect(screen.getByRole('button',{name:'Increase quantity for Coat'})).toBeDisabled();
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Reduce to 1'}));
    await waitFor(()=>expect(mocks.update).toHaveBeenCalledWith({itemId:'stock-line',quantity:1}));
    mounted.rerender(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    expect(screen.queryByText('Only 1 available for this selection.')).not.toBeInTheDocument();
    await waitFor(()=>expect(screen.getByRole('button',{name:'Checkout'})).toBeEnabled());
    expect(screen.getByRole('button',{name:'Increase quantity for Coat'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Checkout'}));
    expect(screen.getByTestId('route')).toHaveTextContent('/checkout');
  });
  it('keeps zero-stock lines and exposes exactly one explicit Remove action on touch', async () => {
    const line={id:'zero-line',productId:'product',quantity:1,maxQuantity:0,itemTotal:1000,product:{id:'product',name:'Coat',price:1000,effectivePrice:1000,isOnSale:false,sizes:[],colors:[],totalStock:20},brand:{id:'brand',name:'Atelier',currency:'NGN'}};
    Object.assign(mocks.state.cart,{items:[line],subtotal:1000,totalQuantity:1});
    mocks.list.mockResolvedValue({items:[]});
    mocks.remove.mockImplementation(payload=>({type:'remove',payload}));
    mocks.dispatch.mockImplementation(action=>action?.type==='remove'?{unwrap:async()=>{Object.assign(mocks.state.cart,{items:[],subtotal:0,totalQuantity:0});}}:undefined);
    const mounted=render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    await waitFor(()=>expect(screen.getByText('This selection is unavailable.',{exact:false})).toBeVisible());
    expect(screen.getByRole('button',{name:'Checkout'})).toBeDisabled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    const actions=screen.getAllByRole('button',{name:'Remove Coat'});
    expect(actions).toHaveLength(1);
    expect(actions[0]).toBeVisible();
    fireEvent.click(actions[0]);
    await waitFor(()=>expect(mocks.remove).toHaveBeenCalledWith('zero-line'));
    mounted.rerender(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/><Path/></MemoryRouter>);
    expect(await screen.findByText('Your bag is empty')).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/bag');
  });

  it('tells two sizes of one piece apart and moves focus on after a removal', async () => {
    const line=(id:string,selectedSize:string)=>({id,productId:'product',quantity:1,itemTotal:1000,selectedSize,selectedColor:'Teal',product:{id:'product',name:'Coat',price:1000,effectivePrice:1000,isOnSale:false,sizes:[],colors:[],totalStock:5},brand:{id:'brand',name:'Atelier',currency:'NGN'}});
    Object.assign(mocks.state.cart,{items:[line('m','M'),line('l','L')],subtotal:2000,totalQuantity:2});
    mocks.list.mockResolvedValue({items:[]});
    mocks.remove.mockImplementation(payload=>({type:'remove',payload}));
    mocks.dispatch.mockImplementation(action=>action?.type==='remove'?{unwrap:async()=>{
      const items=(mocks.state.cart.items as {id:string}[]).filter(item=>item.id!==action.payload);
      Object.assign(mocks.state.cart,{items,subtotal:items.length*1000,totalQuantity:items.length});
    }}:undefined);
    render(<MemoryRouter initialEntries={['/bag']}><CartDrawer pageMode/></MemoryRouter>);
    await waitFor(()=>expect(screen.getByRole('button',{name:'Checkout'})).toBeEnabled());
    expect(screen.getByRole('button',{name:'Decrease quantity for Coat, size L, color Teal'})).toBeInTheDocument();
    const first=screen.getByRole('button',{name:'Remove Coat, size M, color Teal'});
    first.focus();
    fireEvent.click(first);
    const second=screen.getByRole('button',{name:'Remove Coat, size L, color Teal'});
    await waitFor(()=>expect(second).toHaveFocus());
    fireEvent.click(second);
    await waitFor(()=>expect(screen.getByRole('heading',{name:'Your Bag'})).toHaveFocus());
  });
});
