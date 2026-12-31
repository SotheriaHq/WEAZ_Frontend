import {beforeEach,describe,expect,it,vi} from 'vitest';
import {paymentApi} from './PaymentApi';
const mock=vi.hoisted(()=>({get:vi.fn(),post:vi.fn()}));
vi.mock('./httpClient',()=>({apiClient:{get:mock.get,post:mock.post}}));
const reference='TH-UC-synthetic';
const terms={currency:'NGN',subtotalMinor:10000,shippingMinor:2000,netMinor:12000,feeMinor:300,grossMinor:12300,items:[{name:'Dress',size:'',color:'',quantity:1,unitMinor:10000}],delivery:[{methodId:'canonical-courier',earliestDate:'2026-12-27',latestDate:'2026-12-29',rateMinor:2000}],sellerTerms:[{returnsPolicyVersion:'returns',cancellationPolicyVersion:'cancel'}],checkoutTermsVersion:'checkout'};
const proposal={status:'DECISION_REQUIRED',reference,proposalId:'a'.repeat(64),expiresAt:new Date(Date.now()+180000).toISOString(),canAcceptUpdatedTerms:true,canRequestRefundReview:true,original:terms,current:{...terms,delivery:[{...terms.delivery[0],earliestDate:'2026-12-28'}]},changes:['DELIVERY'],reason:null};
describe('authoritative standard recovery API',()=>{
 beforeEach(()=>vi.clearAllMocks());
 it('accepts validated same-payable delivery-only proposal including blank selected size/color',async()=>{
  mock.get.mockResolvedValue({data:proposal});await expect(paymentApi.getStandardDeliveryRecoveryProposal(reference,new AbortController().signal)).resolves.toMatchObject(proposal);
 });
 it.each([{...proposal,reference:'other'},{...proposal,current:{...terms,grossMinor:12301}},{...proposal,changes:['PRICE']},{...proposal,expiresAt:'2000-01-01T00:00:00Z'}])('rejects mismatched, changed price, expired or malformed proposal',async bad=>{
  mock.get.mockResolvedValue({data:bad});await expect(paymentApi.getStandardDeliveryRecoveryProposal(reference,new AbortController().signal)).rejects.toThrow('Unconfirmed');
 });
 it('validates exactly one order and exact reference on accepted decision',async()=>{
  mock.post.mockResolvedValueOnce({data:{reference,status:'PAID',orderIds:['one','two']}}).mockResolvedValueOnce({data:{reference,status:'PAID',orderIds:['one']}});
  const s=new AbortController().signal;
  await expect(paymentApi.submitStandardDeliveryRecovery(reference,proposal.proposalId,'ACCEPT_UPDATED_TERMS',s)).rejects.toThrow('Unconfirmed');
  await expect(paymentApi.submitStandardDeliveryRecovery(reference,proposal.proposalId,'ACCEPT_UPDATED_TERMS',s)).resolves.toEqual({reference,status:'PAID',orderIds:['one']});
  expect(mock.post).toHaveBeenCalledWith('/payment/attempts/'+reference+'/standard-delivery-recovery-decision',{proposalId:proposal.proposalId,choice:'ACCEPT_UPDATED_TERMS'},{signal:s});
 });
});

describe('modern custom queue disclosure capability on unified quote',()=>{
 beforeEach(()=>vi.clearAllMocks());
 it.each([undefined,{addressId:'address',destinationId:'destination',sellers:[{sellerId:'seller',methodId:'method'}]}])('always requests canonical capability with/without standard delivery selection',async selection=>{
  mock.post.mockResolvedValue({data:{payable:true}});
  const signal=new AbortController().signal;
  await paymentApi.quoteUnified('Lagos',signal,selection,{_authScope:7});
  expect(mock.post).toHaveBeenCalledTimes(1);
  expect(mock.post).toHaveBeenCalledWith('/payment/quote-unified',{shippingState:'Lagos',customQueueDisclosureVersion:'CUSTOM_QUEUE_WAIT_V1',...(selection ? {standardDeliverySelection:selection} : {})},{_authScope:7,signal});
 });
});

it('passes exact custom delivery destination to modern unified quote without recipient or phone',async()=>{
  mock.post.mockClear().mockResolvedValue({data:{payable:true}});
  const signal=new AbortController().signal;
  const destination={street:'Fixture Street',apartment:'2',city:'Ikeja',state:'Lagos',postalCode:'100001',country:'Nigeria'};
  await paymentApi.quoteUnified('Lagos',signal,undefined,{_authScope:7},destination);
  expect(mock.post).toHaveBeenCalledTimes(1);
  expect(mock.post).toHaveBeenCalledWith('/payment/quote-unified',{shippingState:'Lagos',customQueueDisclosureVersion:'CUSTOM_QUEUE_WAIT_V1',customQueueDisclosureDestination:destination},{_authScope:7,signal});
});
