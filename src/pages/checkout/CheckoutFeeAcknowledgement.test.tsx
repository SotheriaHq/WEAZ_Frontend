import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CheckoutPage, { resolveCurrentCardValidation } from './CheckoutPage';
import { exactQueueMinor } from './CustomQueueCheckoutDisclosure';

const mocks=vi.hoisted(()=>{
  const address={id:'fixture-address',customerName:'Ada Test',firstName:'Ada',lastName:'Test',street:'1 Allen Avenue',apartment:'',city:'Ikeja',state:'Lagos',postalCode:'100001',country:'Nigeria',phone:'+2348030000000',contactEmail:'buyer@example.test'};
  const quote={currency:'NGN',grandTotal:97500,grandTotalMinor:9750000,standardSubtotal:0,customSubtotal:97500,shippingCost:0,shippingBrandCount:0,discountAmount:0,payable:true,items:[{lineType:'CUSTOM_ORDER',lineId:'custom-fixture'}],quotedAt:'2026-12-01T00:00:00Z',expiresAt:'2099-01-01T00:00:00Z',paystackCustomerFeePolicyActive:true,paystackLocalFeeEstimate:{orderNetMinor:9750000,feeMinor:158630,grossMinor:9908630}};
  return {address,addresses:[address],quote,scope:1,inlinePlan:false,openInline:vi.fn(),resolvePlan:vi.fn(),options:vi.fn(),standardCart: [{id:'line-fixture',productId:'product-fixture',quantity:1,selectedSize:'M',selectedColor:'Indigo',itemTotal:95000,brand:{id:'seller-fixture',name:'Fixture Brand'},product:{id:'product-fixture',name:'Indigo Top',price:95000,effectivePrice:95000}}],customBag:vi.fn(),initialize:vi.fn(),quoteUnified:vi.fn(),dispatch:vi.fn(),validateCard:vi.fn(),state:{cart:{items:[],subtotal:0},user:{profile:{id:'buyer-fixture',firstName:'Ada',lastName:'Test',email:'buyer@example.test',phoneNumber:'+2348030000000'}}}};
});
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>mocks.scope}));
vi.mock('react-redux',()=>({useDispatch:()=>mocks.dispatch,useSelector:(fn:(s:unknown)=>unknown)=>fn(mocks.state)}));
vi.mock('@/features/cartSlice',()=>({fetchCart:()=>({type:'cart/fetch'}),closeCartDrawer:()=>({type:'cart/close'}),selectCartPriceChangeNotices:()=>[],selectCartRemovedItemNotices:()=>[]}));
vi.mock('@/api/PaymentApi',()=>({CHECKOUT_TOTAL_CHANGED:'CHECKOUT_TOTAL_CHANGED',CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED:'CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED',STANDARD_DELIVERY_REQUOTE_REQUIRED:'STANDARD_DELIVERY_REQUOTE_REQUIRED',paymentApi:{
  getPolicy:async()=>({paystack:{customCardEntryEnabled:false,cardholderNameMatchMode:'soft'}}),listSavedCards:async()=>[],
  getStandardDeliveryOptions:mocks.options,quoteUnified:mocks.quoteUnified,initializeUnified:mocks.initialize,validateCard:mocks.validateCard,
}}));
vi.mock('@/api/LegalApi',()=>({LEGAL_PAYMENT_DOCUMENT_KEYS:['PAYMENT_POLICY'],getRequiredLegalAcceptances:async()=>[{documentKey:'PAYMENT_POLICY',version:'payment-v1'}]}));
vi.mock('@/api/StoreApi',()=>({getMyOrders:async()=>({items:[]})}));
vi.mock('@/api/CustomOrderApi',()=>({customOrdersBuyerApi:{listCheckoutBag:async()=>mocks.customBag() ?? ({items:[{sessionId:'custom-fixture',sourceTitle:'Custom fixture',sourceBrandName:'Fixture Brand',measurementCount:5,canProceedToPayment:true,isPriceLockExpired:false,canRelockPrice:false,priceLockExpiresAt:new Date(Date.now()+900000).toISOString(),buyerPriceSummary:{grandTotal:97500,subtotal:95000,shippingFee:2500,queueJumpFee:0,vatAmount:0,currency:'NGN'}}]})}}));
vi.mock('@/lib/customOrderAddressBook',()=>({syncDeliveryAddressBook:async()=>mocks.addresses,toShippingAddress:(saved:typeof mocks.address)=>saved,loadDeliveryAddressBook:()=>[],upsertDeliveryAddress:()=>[mocks.address],pushDeliveryAddressBook:vi.fn(),removeDeliveryAddress:vi.fn()}));
vi.mock('@/hooks/useSmartBack',()=>({useSmartBack:()=>vi.fn()}));
vi.mock('@/lib/inAppPaymentSession',()=>({resolvePaymentGateway:()=> 'PAYSTACK',resolvePaymentLaunchPlan:(session:unknown)=>{mocks.resolvePlan(session);return mocks.inlinePlan?({kind:'INLINE',accessCode:'synthetic-access-code'}):({kind:'CONFIRM'});}}));
vi.mock('@/lib/paystackInline',()=>({openPaystackInline:mocks.openInline}));
vi.mock('@/currency/PriceEstimate',()=>({ChargeCurrencyNotice:()=>null}));
vi.mock('@/components/custom-orders/CustomOrderQueue',()=>({QueueFacts:()=>null}));
vi.mock('@/components/icons/AruIcon',()=>({AruIcon:()=>null}));
vi.mock('@/components/forms/UniversalSelect',()=>({default:({label,value,onChange,options}:any)=><label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>{options.map((o:any)=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}));
vi.mock('framer-motion',()=>({AnimatePresence:({children}:any)=><>{children}</>,motion:{div:({children,className}:any)=><div className={className}>{children}</div>}}));
vi.mock('sonner',()=>({toast:{error:vi.fn(),success:vi.fn(),info:vi.fn()}}));

describe('hosted checkout fee acknowledgement',()=>{
  it('shows independent fee consent before hosted card CTA, blocks until current context is acknowledged, and submits the exact backend quote once',async()=>{
    mocks.dispatch.mockResolvedValue(undefined);
    const modern = queueQuote(1,false);
    mocks.quoteUnified.mockResolvedValue({...modern,items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
    mocks.initialize.mockResolvedValue({reference:'TH-UC-fixture',gateway:'PAYSTACK',reused:false});
    render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
    await screen.findByText('Custom fixture');
    expect(await screen.findByText('Saved shipping addresses')).toBeInTheDocument();
    expect(screen.queryByText(/delivery address book/i)).not.toBeInTheDocument();
    const summary = screen.getByRole('article',{name:'Custom fixture'});
    expect(within(summary).getByText('Paid queue jump').nextElementSibling).toHaveTextContent('₦0.00');
    expect(within(summary).getByText('VAT').nextElementSibling).toHaveTextContent('₦0.00');
    const policyDetails = within(summary).getByText('Payment policy details').closest('details')!;
    expect(policyDetails).not.toHaveAttribute('open');
    expect(within(summary).getByText('Custom fixture').closest('div')).not.toContainElement(within(summary).getByText('Paid queue jump'));
    await waitFor(()=>expect(mocks.quoteUnified).toHaveBeenCalledWith('Lagos',expect.any(AbortSignal),undefined,{_authScope:mocks.scope},{street:mocks.address.street,city:mocks.address.city,state:mocks.address.state,postalCode:mocks.address.postalCode,country:mocks.address.country}));
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const details=await screen.findByRole('checkbox',{name:/I confirm these payment details are correct/});
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    const cta=screen.getByRole('button',{name:'Add new card securely'});
    const policy=screen.getByRole('region',{name:'Custom order payment terms'});
    expect(within(policy).getByText(/Payment is captured when you place the order and held in escrow/)).toBeVisible();
    const queue=within(policy).getByRole('checkbox',{name:/I understand the current custom-order queue/});
    expect(queue).not.toBeChecked();
    fireEvent.click(queue);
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

it.each([false,true])('shows server delivery dates before the hosted card CTA and never automatically sends stale consent (24h pilot=%s)', async (pilot24h) => {
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.quoteUnified.mockReset();
  const destinationId=pilot24h?'ng-la':'lagos-canonical';
  mocks.options.mockReset().mockImplementation((_address,_signal,destination) => Promise.resolve(destination
    ? { status:'AVAILABLE', sellers:[{sellerId:'seller-fixture',methods:[{methodId:'tracked',label:'Tracked'}]}] }
    : { status:'UNAVAILABLE',reason:'DESTINATION_RECONFIRMATION_REQUIRED',destinations:[{destinationId,countryLabel:'Nigeria',subdivisionLabel:'Lagos'}] }));
  Object.assign(mocks.state.cart,{items:mocks.standardCart,subtotal:95000});
  mocks.customBag.mockReturnValue({items:[]});
  const window = {sellerId:'seller-fixture',methodId:'tracked',calendar:'CALENDAR_DAYS',timeZone:'Africa/Lagos',rateMinor:250000,
    dispatchEarliestDate:'2098-12-22',dispatchLatestDate:'2098-12-23',deliveryEarliestDate:'2098-12-24',deliveryLatestDate:'2098-12-27'};
  const legacy = {...mocks.quote,items:[{lineType:'STANDARD_ITEM',lineId:'line-fixture',brandId:'seller-fixture',quantity:1}],standardSubtotal:95000,customSubtotal:0,shippingBrandCount:1,shippingCost:2500};
  const cancelVersion=pilot24h?'{"cancellation":"24h"}':'cancel-v1';
  const returnVersion=pilot24h?'{"accepted":false,"conditions":[],"method":null,"window":null}':'return-v1';
  const pilotPolicy=pilot24h?{scope:'SIT_EXACT_STANDARD_DELIVERY_PILOT_V1',sellerId:'seller-fixture',cancellation:'24h',cancellationPolicyVersion:cancelVersion,returnsPolicyVersion:returnVersion}:undefined;
  let revision=1;
  mocks.quoteUnified.mockImplementation((_state,_signal,selection) => Promise.resolve(selection
    ? {...legacy,standardDelivery:{status:'AVAILABLE',quoteId:'delivery-quote-'+revision,expiresAt:'2099-01-01T00:00:00Z',currency:'NGN',shippingMinor:250000,windows:[window],netMinor:9750000,feeMinor:158630,grossMinor:9908630,feeEstimated:true,feePolicyVersion:'fee-v1',checkoutTermsVersion:'checkout-v1',fittingTerms:'STANDARD_NO_FITTING_V1',sellerTerms:[{sellerId:'seller-fixture',returns:pilot24h?{accepted:false,conditions:[],method:null,window:null}:{accepted:false,conditions:[]},cancellation:pilot24h?'24h':'none',returnsPolicyVersion:returnVersion,cancellationPolicyVersion:cancelVersion}],...(pilotPolicy?{pilotPolicy}:{})}}
    : legacy));
  mocks.initialize.mockImplementationOnce(async () => {
    revision=2;
    throw {response:{status:409,data:{code:'STANDARD_DELIVERY_REQUOTE_REQUIRED'}}};
  }).mockResolvedValueOnce({reference:'TH-UC-delivery-fixture',gateway:'PAYSTACK',reused:false});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
  try {
    await screen.findByText('Indigo Top');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(screen.getByRole('button',{name:'Check delivery dates'}));
    const destination=await screen.findByRole('combobox',{name:'Confirm your delivery destination'});
    expect(destination).toHaveValue('');
    fireEvent.change(destination,{target:{value:destinationId}});
    const method=await screen.findByRole('combobox',{name:'Fixture Brand delivery method'});
    expect(method).toHaveValue('');
    fireEvent.change(method,{target:{value:'tracked'}});
    const delivery=await screen.findByRole('checkbox',{name:/I accept these delivery dates/});
    expect(screen.getByText(/Dispatch: 22 Dec 2098/)).toBeInTheDocument();
    expect(screen.getByText(pilot24h?/Self-service cancellation is available within 24 hours/:/No self-service cancellation/)).toBeVisible();
    if(pilot24h) expect(screen.queryByRole('button',{name:'Continue without confirmed delivery dates'})).not.toBeInTheDocument();
    expect(delivery).not.toBeChecked();
    expect(mocks.quoteUnified).toHaveBeenLastCalledWith('Lagos',expect.any(AbortSignal),{
      addressId:'fixture-address',destinationId,sellers:[{sellerId:'seller-fixture',methodId:'tracked'}],
    },{_authScope:mocks.scope});
    const details=screen.getByRole('checkbox',{name:/I confirm these payment details are correct/});
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    const cta=screen.getByRole('button',{name:'Add new card securely'});
    fireEvent.click(details);
    fireEvent.click(fee);
    fireEvent.click(cta);
    expect(mocks.initialize).not.toHaveBeenCalled();
    fireEvent.click(delivery);
    fireEvent.click(cta);
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).toMatchObject({standardDeliveryAcceptance:{quoteId:'delivery-quote-1',accepted:true}});
    expect(await screen.findByText(/Delivery changed. Review the new dates/)).toBeInTheDocument();
    const refreshed=await screen.findByRole('checkbox',{name:/I accept these delivery dates/});
    expect(refreshed).not.toBeChecked();
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    fireEvent.click(refreshed);
    const refreshedFee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    if (!(refreshedFee as HTMLInputElement).checked) fireEvent.click(refreshedFee);
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(2));
    expect(mocks.initialize.mock.calls[1][0]).toMatchObject({standardDeliveryAcceptance:{quoteId:'delivery-quote-2',accepted:true}});
  } finally {
    mounted.unmount();
    Object.assign(mocks.state.cart,{items:[],subtotal:0});
    mocks.customBag.mockReset();
  }
});

it.each(['bag','actor'])('retains known pilot fence through lost or invalid offers until %s scope changes',async(reset)=>{
  const prior=mocks.state.user.profile;
  const priorScope=mocks.scope;
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.options.mockReset().mockImplementation((_address,_signal,destination)=>Promise.resolve(destination
    ? {status:'AVAILABLE',sellers:[{sellerId:'seller-fixture',methods:[{methodId:'tracked',label:'Tracked'}]}]}
    : {status:'UNAVAILABLE',reason:'DESTINATION_RECONFIRMATION_REQUIRED',destinations:[{destinationId:'ng-la',countryLabel:'Nigeria',subdivisionLabel:'Lagos'}]}));
  Object.assign(mocks.state.cart,{items:mocks.standardCart,subtotal:95000});
  mocks.customBag.mockReturnValue({items:[]});
  const legacy={...mocks.quote,items:[{lineType:'STANDARD_ITEM',lineId:'line-fixture',brandId:'seller-fixture',quantity:1}],standardSubtotal:95000,customSubtotal:0,shippingBrandCount:1,shippingCost:2500};
  const returns={accepted:false,conditions:[],method:null,window:null};
  const returnsPolicyVersion=JSON.stringify(returns);
  const cancellationPolicyVersion='{"cancellation":"24h"}';
  const terms={sellerId:'seller-fixture',returns,cancellation:'24h',returnsPolicyVersion,cancellationPolicyVersion};
  const marker={scope:'SIT_EXACT_STANDARD_DELIVERY_PILOT_V1',sellerId:'seller-fixture',cancellation:'24h',returnsPolicyVersion,cancellationPolicyVersion};
  const window={sellerId:'seller-fixture',methodId:'tracked',calendar:'CALENDAR_DAYS',timeZone:'Africa/Lagos',rateMinor:250000,
    dispatchEarliestDate:'2098-12-22',dispatchLatestDate:'2098-12-23',deliveryEarliestDate:'2098-12-24',deliveryLatestDate:'2098-12-27'};
  let mode:'valid'|'invalid'|'legacy'='valid';
  mocks.quoteUnified.mockReset().mockImplementation((_state,_signal,selection)=>Promise.resolve(selection && mode!=='legacy'
    ? {...legacy,standardDelivery:{status:'AVAILABLE',quoteId:'exact-pilot-fence',expiresAt:'2099-01-01T00:00:00Z',currency:'NGN',
      shippingMinor:250000,windows:[window],netMinor:9750000,feeMinor:158630,grossMinor:9908630,feeEstimated:true,feePolicyVersion:'fee-v1',
      checkoutTermsVersion:'checkout-v1',fittingTerms:'STANDARD_NO_FITTING_V1',sellerTerms:[terms],...(mode==='valid'?{pilotPolicy:marker}:{})}}
    : legacy));
  const view=()=> <MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>;
  const mounted=render(view());
  try {
    await screen.findByText('Indigo Top');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(screen.getByRole('button',{name:'Check delivery dates'}));
    fireEvent.change(await screen.findByRole('combobox',{name:'Confirm your delivery destination'}),{target:{value:'ng-la'}});
    fireEvent.change(await screen.findByRole('combobox',{name:'Fixture Brand delivery method'}),{target:{value:'tracked'}});
    const delivery=await screen.findByRole('checkbox',{name:/I accept these delivery dates/});
    fireEvent.click(delivery);
    expect(delivery).toBeChecked();
    fireEvent.change(screen.getByRole('combobox',{name:'Fixture Brand delivery method'}),{target:{value:''}});
    await waitFor(()=>expect(screen.queryByRole('checkbox',{name:/I accept these delivery dates/})).not.toBeInTheDocument());
    expect(screen.queryByRole('button',{name:'Continue without confirmed delivery dates'})).not.toBeInTheDocument();
    const details=screen.getByRole('checkbox',{name:/I confirm these payment details are correct/});
    if(!(details as HTMLInputElement).checked)fireEvent.click(details);
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    await waitFor(()=>expect(fee).toBeEnabled());
    if(!(fee as HTMLInputElement).checked)fireEvent.click(fee);
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    expect(mocks.initialize).not.toHaveBeenCalled();
    mode='invalid';
    fireEvent.change(screen.getByRole('combobox',{name:'Fixture Brand delivery method'}),{target:{value:'tracked'}});
    expect(await screen.findByText(/selected delivery promise couldn’t be confirmed/i)).toBeVisible();
    expect(screen.queryByRole('button',{name:'Continue without confirmed delivery dates'})).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox',{name:/I accept these delivery dates/})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    expect(mocks.initialize).not.toHaveBeenCalled();
    mode='legacy';
    if(reset==='bag') Object.assign(mocks.state.cart,{items:[{...mocks.standardCart[0],selectedSize:'L'}],subtotal:95000});
    else {mocks.scope++;Object.assign(mocks.state.user,{profile:{...prior,id:'other-buyer-fixture'}});}
    mounted.rerender(view());
    if(reset==='actor') {
      const shipping=screen.queryByRole('button',{name:'Continue to Payment'});
      if(shipping) {
        fireEvent.click(await screen.findByRole('button',{name:/Ada Test.*1 Allen Avenue/i}));
        fireEvent.click(shipping);
      }
      const card=await screen.findByRole('radio',{name:/Card payment/i});
      if(!(card as HTMLInputElement).checked) fireEvent.click(card);
      const start=screen.queryByRole('button',{name:'Check delivery dates'});
      if(start) fireEvent.click(start);
    }
    expect(await screen.findByRole('button',{name:'Continue without confirmed delivery dates'})).toBeEnabled();
    expect(mocks.initialize).not.toHaveBeenCalled();
  }finally{
    mounted.unmount();
    Object.assign(mocks.state.user,{profile:prior});mocks.scope=priorScope;
    Object.assign(mocks.state.cart,{items:[],subtotal:0});mocks.customBag.mockReset();
  }
});

it('returns to legacy checkout only after an explicit opt-out and sends no promise acceptance', async () => {
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset().mockResolvedValue({reference:'TH-UC-legacy-fixture',gateway:'PAYSTACK',reused:false});
  mocks.quoteUnified.mockReset().mockResolvedValue({...mocks.quote,items:[{lineType:'STANDARD',lineId:'line-fixture'}],standardSubtotal:95000,customSubtotal:0,shippingBrandCount:1,shippingCost:2500});
  mocks.options.mockReset().mockResolvedValue({status:'UNAVAILABLE',reason:'DESTINATION_RECONFIRMATION_REQUIRED',destinations:[]});
  Object.assign(mocks.state.cart,{items:mocks.standardCart,subtotal:95000});
  mocks.customBag.mockReturnValue({items:[]});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
  try {
    await screen.findByText('Indigo Top');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    expect(mocks.options).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Check delivery dates'}));
    expect(await screen.findByText(/No verified destination was found/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox',{name:/I accept these delivery dates/})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    expect(mocks.initialize).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Continue without confirmed delivery dates'}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).not.toHaveProperty('standardDeliveryAcceptance');
    expect(mocks.quoteUnified.mock.calls.every(call => call.length === 4 && call[2] === undefined && call[3]._authScope === mocks.scope)).toBe(true);
  } finally {
    mounted.unmount();
    Object.assign(mocks.state.cart,{items:[],subtotal:0});
    mocks.customBag.mockReset();
  }
});

it('blocks direct checkout when server projects insufficient selected-SKU stock', async () => {
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.quoteUnified.mockResolvedValue(mocks.quote);
  mocks.customBag.mockReturnValue({items:[]});
  Object.assign(mocks.state.cart,{items:[{...mocks.standardCart[0], quantity:3, maxQuantity:1}],subtotal:285000});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  try {
    expect(await screen.findByText('Stock changed for items in your bag. Adjust their quantities before checkout.')).toBeVisible();
    const next=screen.getByRole('button',{name:'Continue to Payment'});
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(mocks.initialize).not.toHaveBeenCalled();
  } finally {
    mounted.unmount();
    Object.assign(mocks.state.cart,{items:[],subtotal:0});
    mocks.customBag.mockReset();
  }
});

const queueTerms = {waitingDays:42,retainOpensHoursBeforeExpiry:48,retainClosesHoursBeforeExpiry:12,cancellationVatWithheld:true,garmentDeductionPercent:10,jumpDeductionPercent:10,deliveryRefundedInFull:true,paidPriorityPercent:20,maxConsecutivePriorityPromotions:2,capturedBeforeActive:true,laneAndDatesNotGuaranteed:true,paidJumpOptional:true,shopperCancellationProcessingFeeRefunded:false,companyCausedPaymentRecoverySeparatePolicy:true};
const customLine={lineType:'CUSTOM_ORDER',lineId:'custom-fixture',quantity:1,brandId:'seller-fixture',brandName:'Fixture Brand',lineTotal:97500,lineTotalMinor:9750000,queueJumpFeeMinor:0,prioritySelected:false};
const standardLine={lineType:'STANDARD_ITEM',lineId:'line-fixture'};
const queueQuote=(revision:number,required=true)=>{const quotedAt=new Date(Date.now()-1000).toISOString(); return ({ ...mocks.quote, quotedAt, expiresAt:new Date(Date.now()+900000).toISOString(), items:[standardLine,customLine],standardSubtotal:95000,customSubtotal:97500,grandTotal:192500,grandTotalMinor:19250000,
  customQueueDisclosure:{status:'AVAILABLE',required,quoteId:'00000000-0000-4000-8000-00000000000'+revision,version:'CUSTOM_QUEUE_WAIT_V1',paymentPolicyVersion:'payment-v1',digest:String(revision).repeat(64),quotedAt,expiresAt:new Date(Date.now()+800000).toISOString(),terms:queueTerms,
    lines:[{lineId:'custom-fixture',brandId:'seller-fixture',brandName:'Fixture Brand',advisory:revision===1?'CAPACITY_AVAILABLE_NOW':'WAIT_EXPECTED',protectedUpNext:revision!==1,waitingCount:revision===1?0:2,prioritySelected:false,priorityAvailable:revision!==1,jumpFeeMinor:0,lineTotalMinor:9750000,currency:'NGN'}]}});};

it.each([true,false])('requires exact server queue acceptance for a mixed hosted checkout and resets it after material requote (required=%s)',async(required)=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.customBag.mockReset();
  Object.assign(mocks.state.cart,{items:mocks.standardCart,subtotal:95000});
  let revision=1;
  mocks.quoteUnified.mockReset().mockImplementation(()=>Promise.resolve(queueQuote(revision,required)));
  mocks.initialize.mockReset().mockImplementationOnce(async()=>{revision=2;throw {response:{status:409,data:{code:'CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED'}}};})
    .mockResolvedValueOnce({reference:'TH-UC-queue-fixture',gateway:'PAYSTACK',reused:false});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
  try {
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const policy=await screen.findByRole('region',{name:'Custom order payment terms'});
    expect(within(policy).getByText(/Capacity available now/)).toBeVisible();
    expect(within(policy).getByText(/not guaranteed/)).toBeVisible();
    expect(within(policy).getByText(/Paid queue jump is optional.*Company-caused or stuck-payment/)).toBeVisible();
    expect(within(policy).getByText(/Paid priority charge:/)).toHaveTextContent('₦0.00');
    const consent=within(policy).getByRole('checkbox',{name:/I understand the current custom-order queue/});
    const cta=screen.getByRole('button',{name:'Add new card securely'});
    expect(consent).not.toBeChecked();
    expect(cta).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(cta);
    expect(mocks.initialize).not.toHaveBeenCalled();
    fireEvent.click(consent);
    expect(cta).not.toBeDisabled();
    fireEvent.click(cta);
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).toMatchObject({customQueueDisclosureAcceptance:{quoteId:'00000000-0000-4000-8000-000000000001',version:'CUSTOM_QUEUE_WAIT_V1',digest:'1'.repeat(64),accepted:true}});
    expect(await screen.findByText(/Queue conditions changed before payment/)).toBeVisible();
    const refreshed=await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/});
    await screen.findByText(/Expected status: Waiting/);
    expect(refreshed).not.toBeChecked();
    expect(cta).toBeDisabled();
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    const legal=screen.getByRole('checkbox',{name:/I confirm these payment details are correct/});
    if (!(legal as HTMLInputElement).checked) fireEvent.click(legal);
    fireEvent.click(refreshed);
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    if (!(fee as HTMLInputElement).checked) fireEvent.click(fee);
    fireEvent.click(cta);
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(2));
    expect(mocks.initialize.mock.calls[1][0]).toMatchObject({customQueueDisclosureAcceptance:{quoteId:'00000000-0000-4000-8000-000000000002',version:'CUSTOM_QUEUE_WAIT_V1',digest:'2'.repeat(64),accepted:true}});
    expect(mocks.initialize.mock.calls[1][0].idempotencyKey).not.toBe(mocks.initialize.mock.calls[0][0].idempotencyKey);
  } finally {
    mounted.unmount();
    Object.assign(mocks.state.cart,{items:[],subtotal:0});
    mocks.customBag.mockReset();
  }
});

it('drops modern consent and requotes a different same-state saved shipping address before any fresh attempt',async()=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset().mockResolvedValue({reference:'TH-UC-address-fixture',gateway:'PAYSTACK',reused:false});
  mocks.customBag.mockReset();
  mocks.addresses=[mocks.address,{...mocks.address,id:'second-fixture-address',street:'2 Broad Avenue'}];
  let revision=1;
  const customQuote=()=>({...queueQuote(revision,false),items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
  mocks.quoteUnified.mockReset().mockImplementation(()=>Promise.resolve(customQuote()));
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>);
  try {
    await screen.findByText('Custom fixture');
    await screen.findByText(/2 Broad Avenue/);
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const consent=await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/});
    fireEvent.click(consent);expect(consent).toBeChecked();
    const before=mocks.quoteUnified.mock.calls.length;
    fireEvent.click(within(screen.getByRole('navigation',{name:'Checkout steps'})).getByRole('button',{name:/Shipping/i}));
    revision=2;
    fireEvent.click(screen.getByRole('button',{name:/2 Broad Avenue/}));
    await waitFor(()=>expect(mocks.quoteUnified.mock.calls.length).toBeGreaterThan(before));
    expect(mocks.quoteUnified.mock.calls.at(-1)?.[4]).toEqual({street:'2 Broad Avenue',city:mocks.address.city,state:mocks.address.state,postalCode:mocks.address.postalCode,country:mocks.address.country});
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    const method=await screen.findByRole('radio',{name:/Card payment/i});
    if (!(method as HTMLInputElement).checked) fireEvent.click(method);
    await screen.findByText(/Expected status: Waiting/);
    const refreshed=await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/});
    expect(refreshed).not.toBeChecked();
    expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
    expect(mocks.initialize).not.toHaveBeenCalled();
    const legal=screen.getByRole('checkbox',{name:/I confirm these payment details are correct/});
    if (!(legal as HTMLInputElement).checked) fireEvent.click(legal);
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    if (!(fee as HTMLInputElement).checked) fireEvent.click(fee);
    fireEvent.click(refreshed);
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).toMatchObject({customQueueDisclosureAcceptance:{quoteId:'00000000-0000-4000-8000-000000000002',version:'CUSTOM_QUEUE_WAIT_V1',digest:'2'.repeat(64),accepted:true}});
  }finally{mounted.unmount();mocks.addresses=[mocks.address];mocks.customBag.mockReset();}
});

it('requotes and clears modern consent when a selected SKU changes at the same price',async()=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset().mockResolvedValue({reference:'TH-UC-sku-fixture',gateway:'PAYSTACK',reused:false});
  mocks.customBag.mockReset();
  Object.assign(mocks.state.cart,{items:mocks.standardCart,subtotal:95000});
  let revision=1;
  mocks.quoteUnified.mockReset().mockImplementation(()=>Promise.resolve(queueQuote(revision,false)));
  const view=()=> <MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>;
  const mounted=render(view());
  try {
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const consent=await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/});
    fireEvent.click(consent);expect(consent).toBeChecked();
    const before=mocks.quoteUnified.mock.calls.length;
    revision=2;
    Object.assign(mocks.state.cart,{items:[{...mocks.standardCart[0],selectedSize:'L',selectedColor:'Black'}],subtotal:95000});
    mounted.rerender(view());
    await waitFor(()=>expect(mocks.quoteUnified.mock.calls.length).toBeGreaterThan(before));
    await screen.findByText(/Expected status: Waiting/);
    const refreshed=await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/});
    expect(refreshed).not.toBeChecked();
    expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
    expect(mocks.initialize).not.toHaveBeenCalled();
    const legal=screen.getByRole('checkbox',{name:/I confirm these payment details are correct/});
    if (!(legal as HTMLInputElement).checked) fireEvent.click(legal);
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    if (!(fee as HTMLInputElement).checked) fireEvent.click(fee);
    fireEvent.click(refreshed);
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    expect(mocks.initialize.mock.calls[0][0]).toMatchObject({customQueueDisclosureAcceptance:{quoteId:'00000000-0000-4000-8000-000000000002',version:'CUSTOM_QUEUE_WAIT_V1',digest:'2'.repeat(64),accepted:true}});
  }finally{mounted.unmount();Object.assign(mocks.state.cart,{items:[],subtotal:0});mocks.customBag.mockReset();}
});

it.each([true,false])('blocks hosted payment when explicit server queue advisory is unavailable (required=%s)',async(required)=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.customBag.mockReset();
  mocks.quoteUnified.mockReset().mockResolvedValue({...mocks.quote,items:[customLine],payable:false,customQueueDisclosure:{status:'UNAVAILABLE',required,reason:'QUEUE_ADVISORY_UNAVAILABLE'}});
  render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  await screen.findByText('Custom fixture');
  fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
  fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
  expect(await screen.findByText(/Payment cannot start until the current terms can be confirmed/)).toBeVisible();
  expect(screen.queryByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
  expect(mocks.initialize).not.toHaveBeenCalled();
});

it('blocks a modern custom quote with genuinely absent disclosure instead of downgrading',async()=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.customBag.mockReset();
  mocks.quoteUnified.mockReset().mockResolvedValue({...mocks.quote,items:[customLine],payable:true});
  render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  await screen.findByText('Custom fixture');
  fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
  fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
  expect(await screen.findByText(/Payment cannot start until the current terms can be confirmed/)).toBeVisible();
  expect(screen.queryByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
  expect(mocks.initialize).not.toHaveBeenCalled();
});
it.each([true,false])('blocks explicit queue consent when its payment-policy version differs from current legal document (required=%s)',async(required)=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.customBag.mockReset();
  const valid=queueQuote(1,required);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],customQueueDisclosure:{...valid.customQueueDisclosure,paymentPolicyVersion:'other-policy'}});
  render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  await screen.findByText('Custom fixture');
  fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
  fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
  expect(await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/})).toBeDisabled();
  expect(await screen.findByText(/current payment policy version could not be confirmed/)).toBeVisible();
  expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
  expect(mocks.initialize).not.toHaveBeenCalled();
});
it.each([true,false])('does not accept a valid-looking advisory for a different custom checkout session (required=%s)', async(required)=>{
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.customBag.mockReset();
  const valid=queueQuote(1,required);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],customQueueDisclosure:{...valid.customQueueDisclosure,lines:valid.customQueueDisclosure.lines.map(line=>({...line,lineId:'other-session'}))}});
  render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  await screen.findByText('Custom fixture');
  fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
  fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
  expect(await screen.findByText(/Payment cannot start until the current terms can be confirmed/)).toBeVisible();
  expect(screen.queryByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
  expect(mocks.initialize).not.toHaveBeenCalled();
});


it.each([true,false].flatMap(required => (['wrong quantity','malformed quote ID','wrong brand','wrong brand name','wrong major amount','wrong minor amount','wrong priority fee','wrong priority selection','missing canonical amount','expired disclosure','disclosure after quote expiry','future issued date','missing policy flag','bag mismatch','duplicate custom row','malformed line','wrong custom subtotal','wrong checkout total','null disclosure','unknown status','nonboolean required','explicit undefined disclosure','wrong currency','wrong version'] as const).map(issue => ({required,issue}))))('blocks actual hosted checkout on $issue (required=$required) without a payment attempt', async ({issue,required}) => {
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.initialize.mockReset();
  mocks.customBag.mockReset();
  const valid = queueQuote(1,required);
  const row = {...customLine};
  const disclosure = {...valid.customQueueDisclosure, lines: valid.customQueueDisclosure.lines.map(line => ({...line}))};
  if (issue === 'wrong quantity') row.quantity = 2;
  if (issue === 'malformed quote ID') disclosure.quoteId = 'not-a-uuid';
  if (issue === 'wrong brand') row.brandId = 'other-brand';
  if (issue === 'wrong brand name') row.brandName = 'Different Brand';
  if (issue === 'wrong major amount') row.lineTotal = 97501;
  if (issue === 'wrong minor amount') row.lineTotalMinor += 1;
  if (issue === 'wrong priority fee') row.queueJumpFeeMinor = 100;
  if (issue === 'wrong priority selection') row.prioritySelected = true;
  if (issue === 'missing canonical amount') delete (row as Partial<typeof row>).lineTotalMinor;
  if (issue === 'expired disclosure') disclosure.expiresAt = new Date(Date.now()-1).toISOString();
  if (issue === 'disclosure after quote expiry') disclosure.expiresAt = new Date(Date.now()+1800000).toISOString();
  if (issue === 'future issued date') disclosure.quotedAt = new Date(Date.now()+120000).toISOString();
  if (issue === 'missing policy flag') disclosure.terms = {...disclosure.terms, paidJumpOptional:false};
  if (issue === 'bag mismatch') {
    row.lineTotal = 98000; row.lineTotalMinor = 9800000; disclosure.lines[0].lineTotalMinor = 9800000;
  }
  if (issue === 'unknown status') disclosure.status = 'UNRECOGNIZED';
  if (issue === 'nonboolean required') disclosure.required = 'false' as unknown as boolean;
  if (issue === 'wrong currency') disclosure.lines[0].currency = 'USD';
  if (issue === 'wrong version') disclosure.version = 'UNKNOWN';
  if (issue === 'malformed line') disclosure.lines = [null as unknown as typeof disclosure.lines[number]];
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid, items: issue === 'duplicate custom row' ? [row,row] : [row], customSubtotal: issue === 'wrong custom subtotal' ? 97000 : valid.customSubtotal, grandTotalMinor: issue === 'wrong checkout total' ? valid.grandTotalMinor+1 : valid.grandTotalMinor, customQueueDisclosure: issue === 'null disclosure' ? null : issue === 'explicit undefined disclosure' ? undefined : disclosure});
  render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  await screen.findByText('Custom fixture');
  fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
  fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
  expect(await screen.findByText(/Payment cannot start until the current terms can be confirmed/)).toBeVisible();
  expect(screen.queryByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
  expect(mocks.initialize).not.toHaveBeenCalled();
});


it('does not launch or navigate an old initialized checkout after actor logout and switch',async()=>{
  const prior=mocks.state.user.profile;
  const priorScope=mocks.scope;
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.customBag.mockReset();
  const valid=queueQuote(1);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
  let complete: (value:unknown)=>void=()=>undefined;
  mocks.initialize.mockReset().mockImplementation(()=>new Promise(done=>{complete=done;}));
  const view=()=> <MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<p>Hosted payment route</p>}/></Routes></MemoryRouter>;
  const mounted=render(view());
  try {
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    mocks.scope++;
    await act(async()=>{complete({reference:'synthetic-old-actor',gateway:'PAYSTACK',reused:false});});
    expect(screen.queryByText('Hosted payment route')).not.toBeInTheDocument();
    Object.assign(mocks.state.user,{profile:null}); mounted.rerender(view());
    Object.assign(mocks.state.user,{profile:{...prior,id:'other-buyer-fixture',email:'other@example.invalid'}});mounted.rerender(view());
    await act(async()=>{complete({reference:'synthetic-old-actor',gateway:'PAYSTACK',reused:false});});
    expect(screen.queryByText('Hosted payment route')).not.toBeInTheDocument();
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeInTheDocument();
  } finally {
    mounted.unmount();
    Object.assign(mocks.state.user,{profile:prior}); mocks.scope=priorScope;
    mocks.customBag.mockReset();
  }
});
it('uses backend-compatible currency minor units without silently rounding', () => {
  expect(exactQueueMinor(97500.15, 'NGN')).toBe(9750015);
  expect(exactQueueMinor(97500.151, 'NGN')).toBeNull();
  expect(exactQueueMinor(12, 'JPY')).toBe(12);
  expect(exactQueueMinor(12.5, 'JPY')).toBeNull();
  expect(exactQueueMinor(12.345, 'KWD')).toBe(12345);
  expect(exactQueueMinor(12.3456, 'KWD')).toBeNull();
  expect(exactQueueMinor(10, 'bad')).toBeNull();
});

it('does not fall back to validation when same actor checkout changes during cached validation lookup',async()=>{
  let current=true;
  let settle:(value:any)=>void=()=>undefined;
  const cached=new Promise<any>(done=>{settle=done;});
  const fresh=vi.fn();
  const pending=resolveCurrentCardValidation(()=>current,()=>cached,fresh);
  current=false;
  settle({status:'EXPIRED'});
  await expect(pending).rejects.toThrow(/Checkout details changed/);
  expect(fresh).not.toHaveBeenCalled();
});
it('does not fall back to fresh validation after quote expires during failed cached lookup',async()=>{
  let now=1;
  let fail:(reason:unknown)=>void=()=>undefined;
  const cached=new Promise<any>((_done,reject)=>{fail=reject;});
  const fresh=vi.fn();
  const pending=resolveCurrentCardValidation(()=>now<2,()=>cached,fresh);
  now=2;
  fail(new Error('expired cached session'));
  await expect(pending).rejects.toThrow(/Checkout details changed/);
  expect(fresh).not.toHaveBeenCalled();
});
it('blocks omitted current custom bag lines even with the feature off',async()=>{
  mocks.dispatch.mockResolvedValue(undefined);mocks.initialize.mockReset();mocks.customBag.mockReset();
  mocks.quoteUnified.mockReset().mockResolvedValue({...mocks.quote,items:[standardLine]});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  try{
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    expect(await screen.findByText(/Payment cannot start until the current terms can be confirmed/)).toBeVisible();
    expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
    expect(mocks.initialize).not.toHaveBeenCalled();
  }finally{mounted.unmount();}
});
it('recovers an already initialized same-actor reference through status-only route after quote expires',async()=>{
  mocks.dispatch.mockResolvedValue(undefined);mocks.customBag.mockReset();
  const valid=queueQuote(1);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
  let complete:(value:unknown)=>void=()=>undefined;
  mocks.initialize.mockReset().mockImplementation(()=>new Promise(done=>{complete=done;}));
  const Recovery=()=>{const location=useLocation();return <p>{location.search}</p>;};
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<Recovery/>}/></Routes></MemoryRouter>);
  let clock:ReturnType<typeof vi.spyOn>|undefined;
  try{
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.initialize).toHaveBeenCalledTimes(1));
    clock=vi.spyOn(Date,'now').mockImplementation(()=>Date.parse(valid.expiresAt)+1000);
    await act(async()=>{complete({reference:'synthetic-expired-after-init',gateway:'PAYSTACK',reused:false});});
    const recovery=await screen.findByText(/synthetic-expired-after-init/);
    expect(recovery).toHaveTextContent(/statusOnly=1/);
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
  }finally{clock?.mockRestore();mounted.unmount();}
});

it.each([{reused:true},{},{reused:'false'},{reused:null},{reused:false,nextAction:{type:'PENDING_CONFIRMATION',title:'Confirmation pending',description:'Check the existing reference',instructions:[]}}])('recovers a server-reused, unconfirmed or pending attempt on fresh mount without provider launch: %o',async marker=>{
  mocks.dispatch.mockResolvedValue(undefined);mocks.customBag.mockReset();mocks.inlinePlan=true;
  mocks.resolvePlan.mockClear();mocks.openInline.mockReset();
  const valid=queueQuote(1,false);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
  mocks.initialize.mockReset().mockResolvedValue({reference:'synthetic-reused-status-only',gateway:'PAYSTACK',status:'PENDING',providerAccessCode:'synthetic-never-open',authorizationUrl:'https://provider.example.invalid/never-open',...marker});
  const Recovery=()=>{const location=useLocation();return <p>{location.search}</p>;};
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<Recovery/>}/></Routes></MemoryRouter>);
  try{
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    const recovery=await screen.findByText(/synthetic-reused-status-only/);
    expect(recovery).toHaveTextContent(/statusOnly=1/);
    expect(recovery).toHaveTextContent(/gateway=PAYSTACK/);
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    expect(mocks.resolvePlan).not.toHaveBeenCalled();expect(mocks.openInline).not.toHaveBeenCalled();
  }finally{mounted.unmount();mocks.inlinePlan=false;mocks.customBag.mockReset();}
});

it.each(['delayed SDK','blocked retry','blocked context edit'] as const)('recovers the existing attempt without launching after authority changes: %s',async(mode)=>{
  mocks.dispatch.mockResolvedValue(undefined);mocks.customBag.mockReset();mocks.inlinePlan=true;
  const valid=queueQuote(1);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],standardSubtotal:0,customSubtotal:97500,grandTotal:97500,grandTotalMinor:9750000});
  mocks.initialize.mockReset().mockResolvedValue({reference:'synthetic-inline-recovery',gateway:'PAYSTACK',reused:false});
  let release:()=>void=()=>undefined;
  const opened=vi.fn();
  mocks.openInline.mockReset().mockImplementation((_access,callbacks,authorityCurrent)=>{
    if(mode!=='delayed SDK'){callbacks.onError({message:'popup blocked'}); return Promise.resolve({id:'synthetic'});}
    return new Promise(done=>{release=()=>{if(authorityCurrent()){opened();done({id:'synthetic'});}else done(null);};});
  });
  const Recovery=()=>{const location=useLocation();return <p>{location.search}</p>;};
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/bag/payment-return" element={<Recovery/>}/></Routes></MemoryRouter>);
  let clock:ReturnType<typeof vi.spyOn>|undefined;
  try{
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    fireEvent.click(await screen.findByRole('checkbox',{name:/I understand the current custom-order queue/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I confirm these payment details are correct/}));
    fireEvent.click(screen.getByRole('checkbox',{name:/I understand the payment processing fee/}));
    fireEvent.click(screen.getByRole('button',{name:'Add new card securely'}));
    await waitFor(()=>expect(mocks.openInline).toHaveBeenCalledTimes(1));
    const retry=mode!=='delayed SDK'? await screen.findByRole('button',{name:'Retry secure checkout window'}):null;
    if(retry)expect(screen.getByRole('button',{name:'Add new card securely'})).toBeDisabled();
    if(retry)await waitFor(()=>expect(retry).toBeEnabled());
    if(mode==='blocked context edit'){
      fireEvent.change(screen.getByLabelText('Payment channel'),{target:{value:'BANK_TRANSFER'}});
      expect(await screen.findByRole('button',{name:'Retry secure checkout window'})).toBeVisible();
    }else clock=vi.spyOn(Date,'now').mockImplementation(()=>Date.parse(valid.expiresAt)+1000);
    if(retry)fireEvent.click(screen.getByRole('button',{name:'Retry secure checkout window'}));else await act(async()=>{release();});
    expect(await screen.findByText(/synthetic-inline-recovery/)).toHaveTextContent(/statusOnly=1/);
    expect(opened).not.toHaveBeenCalled();
    expect(mocks.openInline).toHaveBeenCalledTimes(1);
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
  }finally{clock?.mockRestore();mounted.unmount();mocks.inlinePlan=false;}
});

it.each([{theme:'light',waitingCount:0},{theme:'dark',waitingCount:2}])('shows authoritative waiting reason, visible terms, and accessible steps ($theme)',async({theme,waitingCount})=>{
  const oldTheme=document.documentElement.getAttribute('data-theme');
  document.documentElement.setAttribute('data-theme',theme);
  mocks.dispatch.mockResolvedValue(undefined);
  mocks.customBag.mockReset();
  mocks.initialize.mockReset();
  Object.assign(mocks.state.cart,{items:[],subtotal:0});
  const valid=queueQuote(2,false);
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:[customLine],standardSubtotal:0,grandTotal:97500,grandTotalMinor:9750000,customQueueDisclosure:{...valid.customQueueDisclosure,lines:valid.customQueueDisclosure.lines.map(line=>({...line,waitingCount}))}});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  try {
    await screen.findByText('Custom fixture');
    fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const panel=await screen.findByRole('region',{name:'Custom order payment terms'});
    expect(within(panel).getByText('Expected status: Waiting',{exact:true}).tagName).toBe('STRONG');
    if(waitingCount===0) {
      expect(within(panel).getByText(/does not currently have an available production slot/)).toBeVisible();
      expect(within(panel).queryByText(/0 currently waiting|orders ahead of yours/)).not.toBeInTheDocument();
    } else {
      expect(within(panel).getByText('2 orders',{exact:true}).tagName).toBe('STRONG');
      expect(within(panel).getByText(/waiting\. Your queue position is not guaranteed/)).toBeVisible();
      expect(within(panel).queryByText(/ahead of yours/)).not.toBeInTheDocument();
    }
    for(const term of ['10% of the garment subtotal','10% of any paid priority fee','100% of the delivery fee','20% of the garment subtotal']) expect(within(panel).getByText(term,{exact:true}).tagName).toBe('STRONG');
    expect(within(panel).getByText(/processing fee is not refunded when you choose to cancel/)).toBeVisible();
    const queue=within(panel).getByRole('checkbox',{name:/I understand the current custom-order queue/});
    const fee=screen.getByRole('checkbox',{name:/I understand the payment processing fee/});
    expect(queue).not.toBeChecked();expect(fee).not.toBeChecked();
    const opener=within(panel).getByRole('button',{name:/Read more — How the queue works/});
    opener.focus();fireEvent.click(opener);
    const dialog=await screen.findByRole('dialog',{name:'How the queue works'});
    expect(within(dialog).getByRole('list',{name:'Waiting queue steps'})).toHaveTextContent(/Pending:.*Up Next:.*Active:/);
    for(const text of ['42-day','48 and 12 hours','42 days']) expect(within(dialog).getByText(text,{exact:true}).tagName).toBe('STRONG');
    expect(dialog).toHaveTextContent(/may enter Active directly/);
    expect(within(dialog).queryByRole('button',{name:/Read more/})).not.toBeInTheDocument();
    expect(within(dialog).getByText(/possible stages, not a guaranteed queue position/i)).toBeVisible();
    await waitFor(()=>expect(within(dialog).getByRole('button',{name:'Close modal'})).toHaveFocus());
    fireEvent.keyDown(document,{key:'Tab',shiftKey:true});
    expect(within(dialog).getByRole('button',{name:/^Close$/})).toHaveFocus();
    fireEvent.keyDown(document,{key:'Escape'});
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'How the queue works'})).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
    expect(queue).not.toBeChecked();expect(fee).not.toBeChecked();expect(mocks.initialize).not.toHaveBeenCalled();
  } finally {
    mounted.unmount();
    if(oldTheme===null)document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',oldTheme);
  }
});

it.each([{multiple:true,priority:false},{multiple:false,priority:true}])('does not infer capacity or a paid priority rank ($multiple,$priority)',async({multiple,priority})=>{
  mocks.dispatch.mockResolvedValue(undefined);mocks.initialize.mockReset();mocks.customBag.mockReset();
  Object.assign(mocks.state.cart,{items:[],subtotal:0});
  const valid=queueQuote(2,false);
  const lines=multiple?[customLine,{...customLine,lineId:'custom-second'}]:[{...customLine,queueJumpFeeMinor:10000,prioritySelected:true}];
  const bag=lines.map((line,index)=>({sessionId:line.lineId,sourceTitle:index?'Second custom fixture':'Custom fixture',sourceBrandName:'Fixture Brand',measurementCount:5,canProceedToPayment:true,isPriceLockExpired:false,canRelockPrice:false,priceLockExpiresAt:new Date(Date.now()+900000).toISOString(),buyerPriceSummary:{grandTotal:97500,subtotal:priority?94900:95000,shippingFee:2500,queueJumpFee:priority?100:0,vatAmount:0,currency:'NGN'}}));
  mocks.customBag.mockImplementation(()=>({items:bag}));
  const total=97500*lines.length;
  const feeMinor=multiple?200000:158630;
  mocks.quoteUnified.mockReset().mockResolvedValue({...valid,items:lines,standardSubtotal:0,customSubtotal:total,grandTotal:total,grandTotalMinor:total*100,paystackLocalFeeEstimate:{orderNetMinor:total*100,feeMinor,grossMinor:total*100+feeMinor},
    customQueueDisclosure:{...valid.customQueueDisclosure,lines:lines.map(line=>({...valid.customQueueDisclosure.lines[0],lineId:line.lineId,waitingCount:multiple?0:2,jumpFeeMinor:line.queueJumpFeeMinor,prioritySelected:line.prioritySelected,priorityAvailable:true}))}});
  const mounted=render(<MemoryRouter initialEntries={['/checkout']}><Routes><Route path="/checkout" element={<CheckoutPage/>}/></Routes></MemoryRouter>);
  try{
    await screen.findByText('Custom fixture');fireEvent.click(screen.getByRole('button',{name:'Continue to Payment'}));
    fireEvent.click(await screen.findByRole('radio',{name:/Card payment/i}));
    const panel=await screen.findByRole('region',{name:'Custom order payment terms'});
    if(multiple){
      expect(within(panel).getAllByText('Expected status: Waiting',{exact:true})).toHaveLength(2);
      expect(within(panel).getAllByText(/not currently have enough available production slots for all your requests/)).toHaveLength(2);
      expect(within(panel).queryByText(/not currently have an available production slot for your order/)).not.toBeInTheDocument();
    }else{
      expect(within(panel).getByText('2 orders',{exact:true})).toBeVisible();
      expect(within(panel).getByText(/waiting\. Your queue position is not guaranteed/)).toBeVisible();
      expect(within(panel).getByText(/Paid priority selected/)).toBeVisible();
    }
    expect(within(panel).queryByText(/ahead of yours/)).not.toBeInTheDocument();
    expect(within(panel).getByRole('checkbox',{name:/I understand the current custom-order queue/})).not.toBeChecked();
    expect(mocks.initialize).not.toHaveBeenCalled();
  }finally{mounted.unmount();mocks.customBag.mockReset();}
});
