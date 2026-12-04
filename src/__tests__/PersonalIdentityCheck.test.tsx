import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import PersonalIdentityCheck from '@/components/studio/verification/PersonalIdentityCheck';
const api=vi.hoisted(()=>({get:vi.fn(),post:vi.fn()}));
vi.mock('@/api/httpClient',()=>({apiClient:api}));
vi.mock('react-redux',()=>({useSelector:()=>'subject'}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
it('keeps collection hidden when disabled',async()=>{
 api.get.mockResolvedValue({data:{enabled:false}});
 render(<PersonalIdentityCheck brandId="brand"/>);
 await waitFor(()=>expect(api.get).toHaveBeenCalled());
 expect(screen.queryByLabelText('Bank verification number')).toBeNull();
 expect(api.post).not.toHaveBeenCalled();
});
it('clears transient inputs and restores the pending state without another submission',async()=>{
 const base={enabled:true,applicant:true,applicationId:'app',consentVersion:'fixture',disclosure:'Fixture consent'};
 api.get.mockResolvedValueOnce({data:base}).mockResolvedValue({data:{...base,state:'PENDING'}});
 api.post.mockResolvedValue({data:{}});
 render(<PersonalIdentityCheck brandId="brand"/>);
 const bvn=await screen.findByLabelText('Bank verification number');
 fireEvent.change(bvn,{target:{value:'0'.repeat(11)}});
 fireEvent.change(screen.getByLabelText('Linked personal bank code'),{target:{value:'000'}});
 fireEvent.change(screen.getByLabelText('Linked personal account number'),{target:{value:'0'.repeat(10)}});
 fireEvent.click(screen.getByLabelText('Fixture consent'));
 const start=screen.getByRole('button',{name:'Start personal identity check'});
 fireEvent.click(start);fireEvent.click(start);
 expect((bvn as HTMLInputElement).value).toBe('');
 expect(await screen.findByText('Waiting for verification')).toBeTruthy();
 expect(api.post).toHaveBeenCalledTimes(1);
});

it('clears unsent inputs on background and recovers a failed status read',async()=>{
 const base={enabled:true,applicant:true,applicationId:'app',consentVersion:'fixture',disclosure:'Fixture consent'};
 api.get.mockResolvedValueOnce({data:base}).mockRejectedValueOnce(new Error('Interrupted')).mockResolvedValue({data:{...base,state:'PENDING'}});
 render(<PersonalIdentityCheck brandId="brand"/>);
 const input=await screen.findByLabelText('Bank verification number') as HTMLInputElement;
 fireEvent.change(input,{target:{value:'0'.repeat(11)}});
 fireEvent(document,new Event('visibilitychange'));
 expect(input.value).toEqual('');
 await screen.findByRole('alert');
 fireEvent.click(screen.getByRole('button',{name:'Refresh status'}));
 await screen.findByText('Waiting for verification');
 expect(api.post).not.toHaveBeenCalled();
});
it('allows correction of a failed check only on explicit request',async()=>{
 const base={enabled:true,applicant:true,applicationId:'app',disclosure:'Fixture consent'};
 api.get.mockResolvedValueOnce({data:{...base,state:'FAILED'}}).mockResolvedValue({data:base});
 api.post.mockResolvedValue({});
 render(<PersonalIdentityCheck brandId="brand"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Correct details'}));
 await screen.findByLabelText('Bank verification number');
 expect(api.post).toHaveBeenCalledWith('/brands/brand/verification/identity/retry',{});
});
