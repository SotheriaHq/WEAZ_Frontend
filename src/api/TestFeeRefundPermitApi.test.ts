import { describe, expect, it, vi } from 'vitest';
import { apiClient } from './httpClient';
import { testFeeRefundPermitApi } from './TestFeeRefundPermitApi';
vi.mock('./httpClient',()=>({apiClient:{get:vi.fn(),post:vi.fn()}}));
describe('exact sandbox admission API',()=>{
  it('uses only the paired GET and approved POST routes with the scoped request config',async()=>{
    const orderId='11111111-1111-4111-8111-111111111111';
    const disputeId='22222222-2222-4222-8222-222222222222';
    const reference='synthetic-ref';
    const config={_authScope:7,signal:new AbortController().signal};
    const path='/admin/custom-order-queue/orders/'+orderId+'/test-fee-refund-permit';
    vi.mocked(apiClient.get).mockResolvedValueOnce({data:{data:{reference}}});
    vi.mocked(apiClient.post).mockResolvedValueOnce({data:{data:{status:'ISSUED'}}});
    const payload={approved:true as const,reference,disputeId,netMinor:'100',grossMinor:'150',reason:'Synthetic case'};
    await expect(testFeeRefundPermitApi.preview(orderId,disputeId,reference,config)).resolves.toEqual({reference});
    expect(apiClient.get).toHaveBeenCalledWith(path,{...config,params:{disputeId,reference}});
    await expect(testFeeRefundPermitApi.issue(orderId,payload,config)).resolves.toEqual({status:'ISSUED'});
    expect(apiClient.post).toHaveBeenCalledWith(path,payload,config);
  });
});
