import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveExistingBrandConversation } from './resolveExistingBrandConversation';
const resolve=vi.hoisted(()=>vi.fn());vi.mock('@/api/MessagingApi',()=>({messagingApi:{resolveConversation:resolve}}));
const brandId='11111111-1111-4111-8111-111111111111',threadId='22222222-2222-4222-8222-222222222222';
describe('existing brand route identity',()=>{
 beforeEach(()=>resolve.mockReset());
 it('returns exact same brand thread',async()=>{resolve.mockResolvedValue({brandId,threadId});expect(await resolveExistingBrandConversation(brandId)).toBe(threadId);expect(resolve).toHaveBeenCalledWith({brandId});});
 it('404 returns absent, transient error throws',async()=>{resolve.mockRejectedValueOnce({response:{status:404}}).mockRejectedValueOnce({response:{status:503}});expect(await resolveExistingBrandConversation(brandId)).toBeNull();await expect(resolveExistingBrandConversation(brandId)).rejects.toBeTruthy();});
 it('rejects misbound route or invalid thread',async()=>{resolve.mockResolvedValueOnce({brandId:'different',threadId}).mockResolvedValueOnce({brandId,threadId:'invalid'});await expect(resolveExistingBrandConversation(brandId)).rejects.toThrow();await expect(resolveExistingBrandConversation(brandId)).rejects.toThrow();});
 it("accepts a brand known by its owner's id, as Runway knows it",async()=>{const ownerId='33333333-3333-4333-8333-333333333333';resolve.mockResolvedValue({brandId,brandOwnerUserId:ownerId,threadId});expect(await resolveExistingBrandConversation(ownerId)).toBe(threadId);});
 it('still rejects a route whose brand and owner are both someone else',async()=>{resolve.mockResolvedValue({brandId:'other',brandOwnerUserId:'other-owner',threadId});await expect(resolveExistingBrandConversation(brandId)).rejects.toThrow();});
});
