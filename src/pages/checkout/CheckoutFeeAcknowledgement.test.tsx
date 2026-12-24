import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CheckoutPage from './CheckoutPage';

const mocks=vi.hoisted(()=>{
  const address={id:'fixture-address',customerName:'Ada Test',firstName:'Ada',lastName:'Test',street:'1 Allen Avenue',apartment:'',city:'Ikeja',state:'Lagos',postalCode:'100001',country:'Nigeria',phone:'+2348030000000',contactEmail:'buyer@example.test'};
  const quote={currency:'NGN',grandTotal:97500,grandTotalMinor:9750000,standardSubtotal:0,customSubtotal:97500,shippingCost:0,shippingBrandCount:0,discountAmount:0,payable:true,quotedAt:'2026-12-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',paystackCustomerFeePolicyActive:true,paystackLocalFeeEstimate:{orderNetMinor:9750000,feeMinor:158630,grossMinor:9908630}};
  return {address,quote,initialize:vi.fn(),quoteUnified:vi.fn(),dispatch:vi.fn(),validateCard:vi.fn(),state:{cart:{items:[],subtotal:0},user:{profile:{id:'buyer-fixture',firstName:'Ada',lastName:'Test',email:'buyer@example.test',phoneNumber:'+2348030000000'}}}};
});
vi.mock('react-redux',()=>({useDispatch:()=>mocks.dispatch,useSelector:(fn:(s:unknown)=>unknown)=>fn(mocks.state)}));
vi.mock('@/features/cartSlice',()=>({fetchCart:()=>({type:'cart/fetch'}),closeCartDrawer:()=>({type:'cart/close'}),selectCartPriceChangeNotices:()=>[],selectCartRemovedItemNotices:()=>[]}));
vi.mock('@/api/PaymentApi',()=>({CHECKOUT_TOTAL_CHANGED:'CHECKOUT_TOTAL_CHANGED',paymentApi:{
  getPolicy:async()=>({paystack:{customCardEntryEnabled:false,cardholderNameMatchMode:'soft'}}),listSavedCards:async()=>[],
  quoteUnified:mocks.quoteUnified,initializeUnified:mocks.initialize,validateCard:mocks.validateCard,
}}));
vi.mock('@/api/LegalApi',()=>({LEGAL_PAYMENT_DOCUMENT_KEYS:['PAYMENT_POLICY'],getRequiredLegalAcceptances:async()=>[{documentKey:'PAYMENT_POLICY',version:'fixture'}]}));
vi.mock('@/api/StoreApi',()=>({getMyOrders:async()=>({items:[]})}));
vi.mock('@/api/CustomOrderApi',()=>({customOrdersBuyerApi:{listCheckoutBag:async()=>({items:[{sessionId:'custom-fixture',sourceTitle:'Custom fixture',sourceBrandName:'Fixture Brand',measurementCount:5,canProceedToPayment:true,buyerPriceSummary:{grandTotal:97500,subtotal:95000,shippingFee:2500,queueJumpFee:0,vatAmount:0,currency:'NGN'}}]})}}));
vi.mock('@/lib/customOrderAddressBook',()=>({syncDeliveryAddressBook:async()=>[mocks.address],toShippingAddress:()=>mocks.address,loadDeliveryAddressBook:()=>[],upsertDeliveryAddress:()=>[mocks.address],pushDeliveryAddressBook:vi.fn(),removeDeliveryAddress:vi.fn()}));
vi.mock('@/hooks/useSmartBack',()=>({useSmartBack:()=>vi.fn()}));
vi.mock('@/lib/inAppPaymentSession',()=>({resolvePaymentGateway:()=> 'PAYSTACK',resolvePaymentLaunchPlan:()=>({kind:'CONFIRM'})}));
vi.mock('@/lib/paystackInline',()=>({openPaystackInline:vi.fn()}));
vi.mock('@/currency/PriceEstimate',()=>({ChargeCurrencyNotice:()=>null}));
vi.mock('@/components/custom-orders/CustomOrderQueue',()=>({QueueFacts:()=>null}));
vi.mock('@/components/icons/AruIcon',()=>({AruIcon:()=>null}));
vi.mock('@/components/forms/UniversalSelect',()=>({default:({label,value,onChange,options}:any)=><label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>{options.map((o:any)=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}));
vi.mock('framer-motion',()=>({AnimatePresence:({children}:any)=><>{children}</>,motion:{div:({children,className}:any)=><div className={className}>{children}</div>}}));
vi.mock('sonner',()=>({toast:{error:vi.fn(),success:vi.fn(),info:vi.fn()}}));

describe('hosted checkout fee acknowledgement',()=>{
  it('shows independent fee consent before hosted card CTA, blocks until current context is acknowledged, and submits the exact backend quote once',async()=>{
    mocks.dispatch.mockResolvedValue(undefined);
    mocks.quoteUnified.mockResolvedValue(mocks.quote);
    mocks.initialize.mockResolvedValue({reference:'TH-UC-fixture',gateway:'PAYSTACK'});
    render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
    await screen.findByText('Custom fixture');
    const summary = screen.getByRole('article',{name:'Custom fixture'});
    expect(within(summary).getByText('Paid queue jump').nextElementSibling).toHaveTextContent('₦0.00');
    expect(within(summary).getByText('VAT').nextElementSibling).toHaveTextContent('₦0.00');
    const policyDetails = within(summary).getByText('Payment policy details').closest('details')!;
    expect(policyDetails).not.toHaveAttribute('open');
    expect(within(summary).getByText('Custom fixture').closest('div')).not.toContainElement(within(summary).getByText('Paid queue jump'));
    await waitFor(()=>expect(mocks.quoteUnified).toHaveBeenCalledWith('Lagos',expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const details=await screen.findByRole('checkbox',{name:/I confirm these payment details are correct/});
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    const cta=screen.getByRole('button',{name:'Add new card securely'});
    const policy=screen.getByRole('region',{name:'Custom order payment terms'});
    expect(within(policy).getByText(/Custom-order payment is captured at placement/)).toBeVisible();
    expect(policy.compareDocumentPosition(cta)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fee).not.toBeChecked();
    expect(details.compareDocumentPosition(cta)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fee.compareDocumentPosition(cta)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(details);
    fireEvent.click(cta);
    expect(await screen.findByRole('alert')).toHaveTextContent('Confirm the payment processing fee before continuing.');
    expect(mocks.initialize).not.toHaveBeenCalled();
    fireEvent.click(fee);
    expect(fee).toBeChecked();
    fireEvent.change(screen.getByLabelText('Payment channel'),{target:{value:'BANK_TRANSFER'}});
    expect(screen.getByRole('checkbox',{name:/I understand the payment processing fee/})).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Payment channel'),{target:{value:'CARD'}});
    const newFee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    expect(newFee).not.toBeChecked();
    fireEvent.click(newFee);
    expect(screen.getByRole('checkbox',{name:/Save this card for faster checkout/})).not.toBeChecked();
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).toMatchObject({paymentMethod:'PAYSTACK',expectedCurrency:'NGN',expectedTotalMinor:9750000,acceptPaystackProviderFee:true,paymentData:{channel:'CARD',saveNewCard:false,saveNewCardConsent:false}});
    expect(mocks.validateCard).not.toHaveBeenCalled();
  });
});
