import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderConfirmation from './OrderConfirmation';

const mocks = vi.hoisted(() => ({ actor:'buyer',getAttempt:vi.fn(),getBuyerPaymentStatus:vi.fn(),dispatch:vi.fn(),launch:vi.fn() }));
vi.mock('react-redux', () => ({useDispatch:()=>mocks.dispatch,useSelector:(fn:(state:unknown)=>unknown)=>fn({user:{profile:mocks.actor?{id:mocks.actor}:null}})}));
vi.mock('@/api/PaymentApi', () => ({paymentApi:{getAttempt:mocks.getAttempt,getBuyerPaymentStatus:mocks.getBuyerPaymentStatus}}));
vi.mock('@/features/cartSlice',()=>({fetchCart:()=>({type:'cart'}),fetchCustomBagCount:()=>({type:'customBag'})}));
vi.mock('@/lib/paystackInline',()=>({openPaystackInline:mocks.launch}));
vi.mock('@/components/custom-orders/QueueCheckoutDisclosure',()=>({QueuePaymentOutcome:({customOrderIds}:{customOrderIds:string[]})=><div>{'Queue '+customOrderIds.join(',')}</div>}));
vi.mock('sonner',()=>({toast:{error:vi.fn()}}));

const reference='TH-UC-fixture';
const nextAction={type:'BANK_TRANSFER_INSTRUCTIONS',title:'Open secure card checkout',description:'Pay again to continue',instructions:['Transfer now'],ctaLabel:'Continue Payment'};
const base={reference,subjectType:'UNIFIED_CHECKOUT',paymentMethod:'PAYSTACK',gateway:'PAYSTACK',status:'PAID',currency:'NGN',orderIds:['std-order'],customOrderIds:[],providerAccessCode:'old-access',
  nextAction,bankAccount:{bankName:'',accountNumber:'',accountName:'',expiresAt:'invalid'},
  providerFeeBreakdown:{orderNetMinor:9750000,feeMinor:158630,grossMinor:9908630},
  summary:{items:[{name:'Test garment',quantity:1,price:95000}],subtotal:95000,shippingCost:2500,discount:0,grandTotal:97500,shippingName:'',shippingCity:'',shippingState:''}};
function mount(attempt: typeof base | Record<string, unknown>) {
  mocks.getAttempt.mockResolvedValue(attempt);
  const count = (Array.isArray(attempt.orderIds) ? attempt.orderIds.length : 0) + (Array.isArray(attempt.customOrderIds) ? attempt.customOrderIds.length : 0);
  mocks.getBuyerPaymentStatus.mockResolvedValue({ reference, state:attempt.status === 'PAID' ? count ? 'ORDER_READY' : 'CAPTURED_AWAITING_ORDER' : attempt.status === 'REQUIRES_ACTION' ? 'ACTION_REQUIRED' : 'CHECKING',orderCount:count,currency:'NGN',amount:97500,paymentBreakdown:attempt.status === 'PAID' ? {scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'} : undefined });
  return render(<MemoryRouter initialEntries={['/bag/confirmation?reference='+reference]}><OrderConfirmation /></MemoryRouter>);
}

describe('order confirmation authority',()=>{
  beforeEach(()=>{vi.clearAllMocks();mocks.actor='buyer';});

  it('gives committed card success precedence over stale provider instructions and invalid bank data',async()=>{
    mount(base);
    expect(await screen.findByRole('heading',{name:'Your order is placed successfully'})).toBeInTheDocument();
    expect(screen.getByText('std-order')).toBeInTheDocument();
    expect(screen.getByText('Processing fee')).toBeInTheDocument();
    expect(screen.getByText('Amount',{exact:true})).toBeInTheDocument();
    expect(screen.getByText('Total charge',{exact:true})).toBeInTheDocument();
    expect(screen.getByText(/99,086.30/)).toBeInTheDocument();
    expect(screen.queryByText('Open secure card checkout')).not.toBeInTheDocument();
    expect(screen.queryByText('Transfer Details')).not.toBeInTheDocument();
    expect(screen.queryByText(/Invalid Date|Pay again to continue/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/Continue Payment/i})).not.toBeInTheDocument();
    expect(mocks.launch).not.toHaveBeenCalled();
  });
  it('hides the prior receipt when the buyer identity changes',async()=>{
    const view=mount(base);
    expect(await screen.findByText('std-order')).toBeInTheDocument();
    mocks.actor='';
    view.rerender(<MemoryRouter initialEntries={['/bag/confirmation?reference='+reference]}><OrderConfirmation /></MemoryRouter>);
    expect(screen.getByText(/Sign in with the account that paid/)).toBeInTheDocument();
    expect(screen.queryByText('std-order')).not.toBeInTheDocument();
  });
  it('renders committed mixed and custom IDs without replaying payment',async()=>{
    mount({...base,orderIds:['std-order'],customOrderIds:['co-1','co-2']});
    expect(await screen.findByText('co-1')).toBeInTheDocument();
    expect(screen.getByText('co-2')).toBeInTheDocument();
    expect(screen.getByText('std-order')).toBeInTheDocument();
    expect(screen.getByText('Queue co-1,co-2')).toBeInTheDocument();
    expect(screen.getByText('These figures cover the whole checkout, not each order.')).toBeInTheDocument();
    expect(screen.queryByText('Transfer Details')).not.toBeInTheDocument();
    expect(mocks.launch).not.toHaveBeenCalled();
  });
  it('does not claim an order exists when payment is paid without committed IDs',async()=>{
    mount({...base,orderIds:[]});
    expect(await screen.findByRole('heading',{name:'Payment confirmed; order processing'})).toBeInTheDocument();
    expect(screen.queryByText('Standard order ID')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/Continue Payment/i})).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'View payment status'})).toBeInTheDocument();
  });
  it('preserves legitimate pending transfer with valid future instructions and suppresses invalid ones',async()=>{
    mount({...base,status:'REQUIRES_ACTION',paymentMethod:'BANK_TRANSFER',orderIds:[],providerFeeBreakdown:undefined,nextAction:{...nextAction,title:'Complete bank transfer'},bankAccount:{bankName:'Test Bank',accountNumber:'1234567890',accountName:'ARU',expiresAt:'2099-01-01T00:00:00Z'}});
    expect(await screen.findByText('Transfer Details')).toBeInTheDocument();
    expect(screen.getByText('1234567890')).toBeInTheDocument();
    expect(screen.getByRole('heading',{name:'Complete bank transfer'})).toBeInTheDocument();
    expect(screen.queryByText('Amount paid')).not.toBeInTheDocument();
  });
  it('never renders stale empty transfer props or an invalid expiry while pending',async()=>{
    mount({...base,status:'PENDING',orderIds:[],providerFeeBreakdown:undefined});
    expect(await screen.findByRole('heading',{name:'Complete your payment'})).toBeInTheDocument();
    expect(screen.queryByText('Transfer Details')).not.toBeInTheDocument();
    expect(screen.queryByText(/Invalid Date|Transfer now/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/Continue Payment/i})).not.toBeInTheDocument();
  });
});
