import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StandardDeliveryPilot from './StandardDeliveryPilot';

const mock = vi.hoisted(()=>({get:vi.fn(),post:vi.fn(),identity:'admin-test',scope:1}));
vi.mock('@/api/httpClient',()=>({apiClient:{get:mock.get,post:mock.post},getApiSecurityIdentity:()=>mock.identity,getApiSessionScope:()=>mock.scope,subscribeAccessToken:()=>()=>{}}));
const root='/admin/finance/standard-delivery-pilot';
const shopper='11111111-1111-4111-8111-111111111111',seller='22222222-2222-4222-8222-222222222222',product='33333333-3333-4333-8333-333333333333',variant='44444444-4444-4444-8444-444444444444',owner='55555555-5555-4555-8555-555555555555',permit='66666666-6666-4666-8666-666666666666';
const scope={shopperId:shopper,sellerId:seller,variantId:variant,destinationId:'ng-la'};
const valid={...scope,sellerOwnerId:owner,merchant:'sandbox-merchant',ttlSeconds:7200,shopperLabel:'@synthetic-shopper',sellerLabel:'Synthetic Atelier',productLabel:'Synthetic Product',variantLabel:'M · Teal',activePermit:null,anotherPilotActive:false};
const issuedAt=new Date().toISOString();
const active={id:permit,issuedAt,expiresAt:new Date(Date.parse(issuedAt)+7200000).toISOString(),quoteId:null,checkoutSessionId:null,reference:null};
const response=(data:unknown)=>({data});
const setup=(capability:unknown={standardDeliveryPilotAvailable:true,activePermit:null},preview:unknown=valid)=>{
 mock.get.mockImplementation(async(path:string)=>{
  if(path===root+'/capability')return response(capability);
  if(path==='/admin/users')return response({items:[{id:shopper,role:'User',type:'REGULAR',status:'ACTIVE',username:'synthetic-shopper'}]});
  if(path==='/admin/brands')return response({items:[{id:seller,name:'Synthetic Atelier',isStoreOpen:true,verificationStatus:'APPROVED'}]});
  if(path==='/admin/products')return response({items:[{id:product,brandId:seller,name:'Synthetic Product',isActive:true,publicationStatus:'PUBLISHED'}]});
  if(path==='/products/'+product)return response({id:product,brandId:seller,publicationStatus:'PUBLISHED',trackInventory:true,variants:[{id:variant,size:'M',color:'Teal',stock:3}]});
  if(path===root){if(preview instanceof Error)throw preview;return response(preview);}
  throw Error('Unexpected route');
 });
};
async function selectScope(){
 fireEvent.change(screen.getByLabelText('Shopper',{selector:'input'}),{target:{value:'synthetic'}});
 fireEvent.click(screen.getByRole('button',{name:'Search shopper'}));
 await screen.findByRole('option',{name:'@synthetic-shopper'});
 fireEvent.change(screen.getByLabelText('Shopper',{selector:'select'}),{target:{value:shopper}});
 fireEvent.change(screen.getByLabelText('Seller',{selector:'input'}),{target:{value:'Synthetic'}});
 fireEvent.click(screen.getByRole('button',{name:'Search seller'}));
 await screen.findByRole('option',{name:'Synthetic Atelier'});
 fireEvent.change(screen.getByLabelText('Seller',{selector:'select'}),{target:{value:seller}});
 fireEvent.change(screen.getByLabelText('Product',{selector:'input'}),{target:{value:'Synthetic'}});
 fireEvent.click(screen.getByRole('button',{name:'Search product'}));
 await screen.findByRole('option',{name:'Synthetic Product'});
 fireEvent.change(screen.getByLabelText('Product',{selector:'select'}),{target:{value:product}});
 await screen.findByRole('option',{name:/M · Teal/});
 fireEvent.change(screen.getByLabelText('Tracked variant'),{target:{value:variant}});
 fireEvent.click(screen.getByRole('button',{name:'Read exact test scope'}));
}
describe('SIT standard-delivery pilot',()=>{
 beforeEach(()=>{vi.clearAllMocks();mock.identity='admin-test';mock.scope=1;});
 it('does not render any pilot controls unless server capability is explicitly enabled',async()=>{
  setup({standardDeliveryPilotAvailable:false,activePermit:null});render(<StandardDeliveryPilot/>);
  await waitFor(()=>expect(mock.get).toHaveBeenCalledWith(root+'/capability',expect.anything()));
  expect(screen.queryByText(/Standard delivery recovery pilot/)).not.toBeInTheDocument();expect(mock.post).not.toHaveBeenCalled();
 });
 it('reviews selected records without showing internal IDs and issues exact scope only after affirmative confirmation',async()=>{
  setup();mock.post.mockResolvedValue(response({...scope,...active,sellerOwnerId:owner,merchant:'sandbox-merchant',revokedAt:null,destinationCatalog:[{id:'ng-la',countryCode:'NG',subdivisionCode:'LA',timeZones:['Africa/Lagos']}]}));
  render(<StandardDeliveryPilot/>);await screen.findByText(/Standard delivery recovery pilot/);
  fireEvent.click(screen.getByText(/Standard delivery recovery pilot/));await selectScope();
  expect(await screen.findByRole('region',{name:'Verified pilot scope'})).toBeVisible();
  expect(mock.get).toHaveBeenCalledWith(root,expect.objectContaining({params:scope}));expect(mock.post).not.toHaveBeenCalled();
  expect(document.body.textContent).not.toContain(shopper);
  const issue=screen.getByRole('button',{name:/Issue exact test pilot/});
  expect(issue).toBeDisabled();fireEvent.change(screen.getByLabelText('Approval reason'),{target:{value:'Explicit owner test approval'}});
  expect(issue).toBeDisabled();fireEvent.click(screen.getByLabelText(/I have reviewed and explicitly approve/));fireEvent.click(issue);
  expect(await screen.findByText(/Pilot issued/)).toBeVisible();
  expect(mock.post).toHaveBeenCalledTimes(1);expect(mock.post).toHaveBeenCalledWith(root,{...scope,approved:true,reason:'Explicit owner test approval'},expect.anything());
 });
 it('rejects mismatched preview and refuses issuance',async()=>{
  setup(undefined,{...valid,sellerOwnerId:shopper});render(<StandardDeliveryPilot/>);
  fireEvent.click(await screen.findByText(/Standard delivery recovery pilot/));await selectScope();
  expect(await screen.findByText(/scope is not available/)).toBeVisible();
  expect(screen.queryByRole('button',{name:/Issue exact/})).not.toBeInTheDocument();expect(mock.post).not.toHaveBeenCalled();
 });
 it('explains known unsupported seller terms without allowing issuance',async()=>{
  const error=Object.assign(new Error('Conflict'),{response:{status:409,data:{message:'Selected seller cancellation or return policy is unsupported by this exact standard delivery test pilot'}}});
  setup(undefined,error);render(<StandardDeliveryPilot/>);
  fireEvent.click(await screen.findByText(/Standard delivery recovery pilot/));await selectScope();
  expect(await screen.findByText(/seller’s current cancellation or return policy does not support/)).toBeVisible();
  expect(screen.queryByRole('button',{name:/Issue exact/})).not.toBeInTheDocument();expect(mock.post).not.toHaveBeenCalled();
 });
 it('can revoke the sole active pilot after refresh, but not without separate confirmation',async()=>{
  setup({standardDeliveryPilotAvailable:true,activePermit:{id:permit,expiresAt:active.expiresAt,reference:'TH-UC-synthetic'}});
  mock.post.mockResolvedValue(response({id:permit,revokedAt:new Date().toISOString()}));render(<StandardDeliveryPilot/>);
  fireEvent.click(await screen.findByText(/Standard delivery recovery pilot/));
  expect(screen.getByText(/TH-UC-synthetic/)).toBeVisible();
  const revoke=screen.getByRole('button',{name:'Revoke active pilot'});expect(revoke).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/I approve revoking this sole active pilot/));fireEvent.click(revoke);
  expect(await screen.findByText(/Pilot revoked/)).toBeVisible();expect(mock.post).toHaveBeenCalledWith(root+'/'+permit+'/revoke',undefined,expect.anything());
 });
});
