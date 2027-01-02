import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/api/PaymentApi', () => ({ paymentApi: {} }));
import { exactStandardDelivery, hasPilotCancellationEvidence, StandardDeliveryCheckoutPanel } from './StandardDeliveryCheckout';
import type { UnifiedCheckoutQuote, StandardDeliverySelection } from '@/api/PaymentApi';

type Props = React.ComponentProps<typeof StandardDeliveryCheckoutPanel>;
const show = (reason: string) => render(
  <StandardDeliveryCheckoutPanel
    controls={{ active: true, options: { context: 'a', error: false, value: { status: 'UNAVAILABLE', reason } }, validOptions: null,
      selected: {}, destinationId: null, deliveryError: null, stop: vi.fn() } as unknown as Props['controls']}
    quote={null} names={{}} addressId="home" pending={false} submitting={false} retryQuote={vi.fn()} />,
);

afterEach(cleanup);

it.each([
  ['UNSUPPORTED_CHECKOUT', /aren’t available for this order/],
  ['MISSING_SELLER_RULE', /hasn’t set delivery dates for your area/],
])('says why there is no delivery date (%s) and that payment can go on', (reason, words) => {
  show(reason);
  const message = screen.getByRole('status');
  expect(message).toHaveTextContent(words);
  expect(message).toHaveTextContent('You can still continue to payment.');
  expect(screen.getByRole('button', { name: 'Continue without confirmed delivery dates' })).toBeEnabled();
});

it('explains incompatible seller terms for the test and does not offer payment without confirmed dates', () => {
  show('UNSUPPORTED_SELLER_TERMS');
  expect(screen.getByRole('status')).toHaveTextContent('This seller’s current cancellation or return policy does not support this delivery-date test.');
  expect(screen.queryByRole('button', { name: 'Continue without confirmed delivery dates' })).not.toBeInTheDocument();
});

const exactSelection: StandardDeliverySelection = { addressId:'home', destinationId:'ng-la', sellers:[{sellerId:'seller',methodId:'standard'}] };
const exactNow=Date.parse('2027-01-01T00:00:00Z');
const returnsVersion=JSON.stringify({accepted:true,conditions:['Unworn'],method:'store',window:'7 days'});
const pilotQuote=()=>({
  currency:'NGN', shippingCost:2500, grandTotalMinor:8450000,
  paystackLocalFeeEstimate:{orderNetMinor:8450000,feeMinor:138833,grossMinor:8588833},
  items:[{lineType:'STANDARD_ITEM',brandId:'seller',quantity:1}],
  standardDelivery:{
    status:'AVAILABLE',quoteId:'quote-exact', expiresAt:'2027-01-01T01:00:00Z',currency:'NGN',
    shippingMinor:250000,netMinor:8450000,feeMinor:138833,grossMinor:8588833,feeEstimated:true,
    feePolicyVersion:'fee-v1',checkoutTermsVersion:'checkout-v1',fittingTerms:'STANDARD_NO_FITTING_V1',
    windows:[{sellerId:'seller',methodId:'standard',calendar:'CALENDAR_DAYS',timeZone:'Africa/Lagos',rateMinor:250000,
      dispatchEarliestDate:'2027-01-04',dispatchLatestDate:'2027-01-06',deliveryEarliestDate:'2027-01-05',deliveryLatestDate:'2027-01-08'}],
    sellerTerms:[{sellerId:'seller',returns:{accepted:true,window:'7 days',method:'store',conditions:['Unworn']},cancellation:'24h',
      cancellationPolicyVersion:'{"cancellation":"24h"}',returnsPolicyVersion:returnsVersion}],
    pilotPolicy:{scope:'SIT_EXACT_STANDARD_DELIVERY_PILOT_V1',sellerId:'seller',cancellation:'24h',
      cancellationPolicyVersion:'{"cancellation":"24h"}',returnsPolicyVersion:returnsVersion},
  },
});
type PilotFixture=ReturnType<typeof pilotQuote>;
const validated=(quote:PilotFixture,selection=exactSelection)=>exactStandardDelivery(quote as unknown as UnifiedCheckoutQuote,selection,exactNow);

it('validates exactly scoped 24h terms and renders truthful cancellation and existing return terms without automatic consent',()=>{
  const quote=validated(pilotQuote());
  expect(quote?.quoteId).toBe('quote-exact');
  if(!quote)throw Error('Expected exact quote');
  const accept=vi.fn();
  render(<StandardDeliveryCheckoutPanel controls={{ active:true,selection:exactSelection,options:null,validOptions:null,selected:{},
    destinationId:'ng-la',deliveryError:null,acceptedFor:()=>false,accept,stop:vi.fn() } as unknown as Props['controls']}
    quote={quote} names={{seller:'Fixture Brand'}} addressId="home" pending={false} submitting={false} retryQuote={vi.fn()}/>);
  expect(screen.getByText(/Self-service cancellation is available within 24 hours of placing a paid order, before dispatch/)).toBeVisible();
  expect(screen.getByText(/Returns: 7 days. Store./)).toBeVisible();
  expect(screen.getByText(/Conditions: Unworn/)).toBeVisible();
  expect(screen.getByText(/Final processing fees are shown at secure payment/)).toBeVisible();
  expect(screen.getByRole('checkbox',{name:/I accept these delivery dates/})).not.toBeChecked();
  expect(accept).not.toHaveBeenCalled();
});

it.each([
  ['missing marker',(q:PilotFixture)=>Reflect.deleteProperty(q.standardDelivery,'pilotPolicy')],
  ['wrong scope',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.scope='GLOBAL'}],
  ['forged seller',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.sellerId='other'}],
  ['wrong cancellation choice',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.cancellation='none'}],
  ['forged cancellation version',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.cancellationPolicyVersion='other'}],
  ['forged matching noncanonical cancellation version',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.cancellationPolicyVersion='other';q.standardDelivery.sellerTerms[0].cancellationPolicyVersion='other'}],
  ['malformed matching returns versions',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.returnsPolicyVersion='opaque';q.standardDelivery.sellerTerms[0].returnsPolicyVersion='opaque'}],
  ['oversized matching canonical returns version',(q:PilotFixture)=>{
    const returns=q.standardDelivery.sellerTerms[0].returns;returns.conditions=['x'.repeat(8192)];
    const version=JSON.stringify({accepted:returns.accepted,conditions:returns.conditions,method:returns.method,window:returns.window});
    q.standardDelivery.pilotPolicy.returnsPolicyVersion=version;q.standardDelivery.sellerTerms[0].returnsPolicyVersion=version;
  }],
  ['altered returns window against version',(q:PilotFixture)=>{q.standardDelivery.sellerTerms[0].returns.window='30 days'}],
  ['altered returns conditions against version',(q:PilotFixture)=>{q.standardDelivery.sellerTerms[0].returns.conditions.push('Changed')}],
  ['null seller terms',(q:PilotFixture)=>{Reflect.set(q.standardDelivery.sellerTerms,'0',null)}],
  ['null delivery window',(q:PilotFixture)=>{Reflect.set(q.standardDelivery.windows,'0',null)}],
  ['null returns',(q:PilotFixture)=>{Reflect.set(q.standardDelivery.sellerTerms[0],'returns',null)}],
  ['missing method field',(q:PilotFixture)=>{Reflect.deleteProperty(q.standardDelivery.sellerTerms[0].returns,'method')}],
  ['non-NGN currency',(q:PilotFixture)=>{q.currency='USD';q.standardDelivery.currency='USD'}],
  ['mismatched returns version',(q:PilotFixture)=>{q.standardDelivery.pilotPolicy.returnsPolicyVersion='other'}],
  ['expired quote',(q:PilotFixture)=>{q.standardDelivery.expiresAt='2027-01-01T00:00:00Z'}],
  ['mismatched fee',(q:PilotFixture)=>{q.standardDelivery.grossMinor+=1}],
  ['different method',(q:PilotFixture)=>{q.standardDelivery.windows[0].methodId='express'}],
  ['wrong item seller',(q:PilotFixture)=>{q.items[0].brandId='other'}],
  ['multiple quantity',(q:PilotFixture)=>{q.items[0].quantity=2}],
  ['custom item',(q:PilotFixture)=>{q.items[0].lineType='CUSTOM_ORDER'}],
  ['multiple items',(q:PilotFixture)=>{q.items.push({...q.items[0]})}],
] satisfies [string,(q:PilotFixture)=>unknown][])('fails closed for %s',(_name,mutate)=>{
  const quote=pilotQuote(); mutate(quote);
  expect(validated(quote)).toBeNull();
});

it('rejects a 24h quote outside canonical Lagos exact scope',()=>{
  expect(validated(pilotQuote(),{...exactSelection,destinationId:'ng-other'})).toBeNull();
});

it('keeps ordinary none policy unchanged and refuses unmarked 24h or inconsistent marker',()=>{
  const quote=pilotQuote();
  Reflect.deleteProperty(quote.standardDelivery,'pilotPolicy');
  expect(validated(quote)).toBeNull();
  quote.standardDelivery.sellerTerms[0].cancellation='none';
  quote.standardDelivery.sellerTerms[0].cancellationPolicyVersion='cancel-v1';
  expect(validated(quote,{...exactSelection,destinationId:'other-canonical'})).not.toBeNull();
  quote.standardDelivery.pilotPolicy=pilotQuote().standardDelivery.pilotPolicy;
  expect(validated(quote)).toBeNull();
});

it('does not offer legacy fallback for malformed or unmarked 24h quote evidence',()=>{
  const quote=pilotQuote(); Reflect.deleteProperty(quote.standardDelivery,'pilotPolicy');
  const offered=quote as unknown as UnifiedCheckoutQuote;
  const controls={active:true,selection:exactSelection,options:null,validOptions:null,selected:{},
    destinationId:'ng-la',deliveryError:null,stop:vi.fn()} as unknown as Props['controls'];
  expect(validated(quote)).toBeNull();
  expect(hasPilotCancellationEvidence(offered)).toBe(true);
  render(<StandardDeliveryCheckoutPanel controls={controls} quote={null} names={{}} addressId="home"
    pending={false} submitting={false} retryQuote={vi.fn()} pilotCancellationEvidence={hasPilotCancellationEvidence(offered)}/>);
  expect(screen.getByText(/selected delivery promise couldn’t be confirmed/i)).toBeVisible();
  expect(screen.queryByRole('button',{name:'Continue without confirmed delivery dates'})).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox',{name:/I accept these delivery dates/})).not.toBeInTheDocument();
});

it.each(['MISSING_SELLER_RULE','UNSUPPORTED_CHECKOUT'])('known pilot fence does not invite payment on replacement options failure %s',reason=>{
  render(<StandardDeliveryCheckoutPanel controls={{active:true,options:{context:'a',error:false,value:{status:'UNAVAILABLE',reason}},
    validOptions:null,selected:{},destinationId:null,deliveryError:null,stop:vi.fn()} as unknown as Props['controls']}
    quote={null} names={{}} addressId="home" pending={false} submitting={false} retryQuote={vi.fn()} pilotCancellationEvidence/>);
  expect(screen.getByRole('status')).toHaveTextContent('Check the delivery method again before paying.');
  expect(screen.queryByRole('button',{name:'Continue without confirmed delivery dates'})).not.toBeInTheDocument();
});
