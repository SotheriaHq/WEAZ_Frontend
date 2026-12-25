import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import StorePaymentAccountPanel from './StorePaymentAccountPanel';
import { SecurityVerificationError, SecurityVerificationCancelled } from '@/auth/securityChallenge';

const fixture=vi.hoisted(()=>({get:vi.fn(),banks:vi.fn(),verify:vi.fn(),save:vi.fn(),success:vi.fn(),error:vi.fn()}));
vi.mock('react-redux',()=>({useSelector:(fn:any)=>fn({user:{profile:{id:'buyer-fixture',activeBrandId:'brand-fixture',role:'Brand'}}})}));
vi.mock('@/api/httpClient',()=>({getApiSecurityIdentity:()=> 'buyer-fixture:session:0:Brand',getApiSessionScope:()=>1}));
vi.mock('@/api/StoreApi',()=>({getStorePaymentAccount:fixture.get,listStorePaymentBanks:fixture.banks,verifyStorePaymentAccount:fixture.verify,updateStorePaymentAccount:fixture.save}));
vi.mock('sonner',()=>({toast:{error:fixture.error,success:fixture.success}}));
vi.mock('@/components/forms/UniversalSelect',()=>({default:()=> <div>Bank picker fixture</div>}));
vi.mock('@/components/media/MediaRenderer',()=>({default:()=>null}));
vi.mock('@/components/loaders/MuseLoader',()=>({MuseLoader:()=>null}));
vi.mock('@/components/ui/ConfirmDialog',()=>({default:()=>null}));
const pending={brandId:'brand-fixture',provider:'PAYSTACK',isRequiredForStoreOpen:true,suggestedDefaults:{businessName:'Fixture',primaryContactName:'',primaryContactEmail:'',primaryContactPhone:''},account:{status:'PENDING_SETUP',isReady:false}};
const bank={id:1,code:'001',name:'Test Bank',currency:'NGN'};
async function ready(){
 render(<MemoryRouter><StorePaymentAccountPanel mode="wizard"/></MemoryRouter>);
 const input=await screen.findByLabelText('Account number');
 await waitFor(()=>expect(input).not.toBeDisabled());
 fireEvent.change(input,{target:{value:'1234567890'}});
 expect(await screen.findByText('Sandbox result · ownership not verified')).toBeTruthy();
 expect(screen.getAllByText('Fixture Name')).toHaveLength(1);
 fireEvent.click(screen.getByRole('checkbox'));
 return input;
}
describe('payout account save feedback',()=>{
 beforeEach(()=>{vi.resetAllMocks();Object.defineProperty(window,'matchMedia',{configurable:true,writable:true,value:(query:string)=>({matches:false,media:query,addEventListener:()=>{},removeEventListener:()=>{}})});fixture.get.mockResolvedValue(pending);fixture.banks.mockResolvedValue([bank]);fixture.verify.mockResolvedValue({bankCode:'001',bankName:'Test Bank',accountName:'Fixture Name',maskedAccountNumber:'******7890',confirmationToken:'fixture-confirmation',resolution:{status:'SYNTHETIC'}});});
 it('shows persistent genuine MFA failure, preserves confirmation and opens security settings',async()=>{
   fixture.save.mockRejectedValue(new SecurityVerificationError('Open Password & security to set up verification, then retry this action.'));
   const input=await ready();
   fireEvent.click(screen.getByRole('button',{name:'Save and sync account'}));
   expect(await screen.findByRole('alert')).toHaveTextContent('Open Password & security');
   expect(screen.getByRole('link',{name:'Open Password & security'})).toHaveAttribute('href','/settings?tab=account-security');
   expect(input).toHaveValue('1234567890');expect(screen.getByRole('checkbox')).toBeChecked();
   expect(fixture.save).toHaveBeenCalledWith(expect.objectContaining({confirmationToken:'fixture-confirmation'}));
   expect(fixture.success).not.toHaveBeenCalled();
 });
 it('cancellation remains visible and no success is claimed',async()=>{
   fixture.save.mockRejectedValue(new SecurityVerificationCancelled('Verification cancelled.'));
   await ready();fireEvent.click(screen.getByRole('button',{name:'Save and sync account'}));
   expect(await screen.findByRole('alert')).toHaveTextContent('Verification cancelled.');
   expect(fixture.success).not.toHaveBeenCalled();
 });
 it('pending response is visibly pending, not synced',async()=>{
   fixture.save.mockResolvedValue({...pending,account:{status:'PENDING_SYNC',isReady:false,bankCode:'001',maskedAccountNumber:'******7890',bankName:'Test Bank'}});
   await ready();fireEvent.click(screen.getByRole('button',{name:'Save and sync account'}));
   expect(await screen.findByText('Account saved. Synchronization is still pending; refresh status before retrying.')).toBeTruthy();
   expect(fixture.success).not.toHaveBeenCalled();
 });
});
