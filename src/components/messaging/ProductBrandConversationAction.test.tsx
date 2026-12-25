import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import ProductBrandConversationAction from './ProductBrandConversationAction';
const fixture=vi.hoisted(()=>({resolve:vi.fn(),send:vi.fn(),navigate:vi.fn(),info:vi.fn(),error:vi.fn(),success:vi.fn(),identity:'buyer:session',epoch:1}));
vi.mock('react-router-dom',()=>({useNavigate:()=>fixture.navigate}));
vi.mock('sonner',()=>({toast:{info:fixture.info,error:fixture.error,success:fixture.success}}));
vi.mock('@/api/httpClient',()=>({getApiSecurityIdentity:()=>fixture.identity,getApiSessionScope:()=>fixture.epoch}));
vi.mock('@/api/MessagingApi',()=>({messagingApi:{sendBrandMessage:fixture.send}}));
vi.mock('@/lib/resolveExistingBrandConversation',()=>({resolveExistingBrandConversation:fixture.resolve}));
describe('product brand conversation',()=>{
 beforeEach(()=>{vi.clearAllMocks();fixture.identity='buyer:session';fixture.epoch=1;});
 it('routes only existing exact brand thread, coalesces concurrent presses',async()=>{
   fixture.resolve.mockResolvedValue('thread-id');
   render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked={false}/>);
   const button=screen.getByRole('button',{name:'Message Brand'});fireEvent.click(button);fireEvent.click(button);
   await waitFor(()=>expect(fixture.navigate).toHaveBeenCalledWith('/messages?threadId=thread-id'));
   expect(fixture.resolve).toHaveBeenCalledTimes(1);
   expect(fixture.resolve).toHaveBeenCalledWith('brand-id');
 });
 it('blocks own brand and guest lookup',()=>{
   const {rerender}=render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked/>);
   expect((screen.getByRole('button',{name:'Message Brand'}) as HTMLButtonElement).disabled).toBe(true);
   rerender(<ProductBrandConversationAction brandId="brand-id" authenticated={false} blocked={false}/>);
   fireEvent.click(screen.getByRole('button',{name:'Message Brand'}));
   expect(fixture.info).toHaveBeenCalled();expect(fixture.resolve).not.toHaveBeenCalled();
 });
 it('reports absent conversation without writing when new conversation is not authorized',async()=>{
   fixture.resolve.mockResolvedValue(null);
   render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked={false}/>);
   fireEvent.click(screen.getByRole('button',{name:'Message Brand'}));
   await waitFor(()=>expect(fixture.info).toHaveBeenCalled());
   expect(fixture.navigate).not.toHaveBeenCalled();
 });
 it('opens the shopper composer after authoritative absence, then only explicit Send writes plain content',async()=>{
   fixture.resolve.mockResolvedValueOnce(null).mockResolvedValueOnce('thread-id');
   fixture.send.mockResolvedValueOnce({});
   render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked={false} allowNewConversation/>);
   fireEvent.click(screen.getByRole('button',{name:'Message Brand'}));
   const input=await screen.findByRole('textbox',{name:'Message this brand'});
   expect(fixture.send).not.toHaveBeenCalled();
   fireEvent.change(input,{target:{value:'Fixture question'}});
   fireEvent.click(screen.getByRole('button',{name:'Send message'}));
   await waitFor(()=>expect(fixture.navigate).toHaveBeenCalledWith('/messages?threadId=thread-id'));
   expect(fixture.send).toHaveBeenCalledOnce();
   expect(fixture.send).toHaveBeenCalledWith('brand-id',{bodyText:'Fixture question',clientMessageId:expect.any(String)});
 });
 it('reuses its idempotency key for an explicit retry after an uncertain send',async()=>{
   fixture.resolve.mockResolvedValueOnce(null).mockResolvedValueOnce('thread-id');
   fixture.send.mockRejectedValueOnce(new Error('uncertain')).mockResolvedValueOnce({});
   render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked={false} allowNewConversation/>);
   fireEvent.click(screen.getByRole('button',{name:'Message Brand'}));
   const input=await screen.findByRole('textbox',{name:'Message this brand'});
   fireEvent.change(input,{target:{value:'Fixture question'}});
   fireEvent.click(screen.getByRole('button',{name:'Send message'}));
   await waitFor(()=>expect(fixture.error).toHaveBeenCalled());
   fireEvent.click(screen.getByRole('button',{name:'Send message'}));
   await waitFor(()=>expect(fixture.send).toHaveBeenCalledTimes(2));
   expect(fixture.send.mock.calls[0][1]).toEqual(fixture.send.mock.calls[1][1]);
 });
 it('does not route a late old session response',async()=>{
   let finish!: (value:string)=>void;
   fixture.resolve.mockReturnValue(new Promise<string>(resolve=>{finish=resolve;}));
   const {rerender}=render(<ProductBrandConversationAction brandId="brand-id" actorId="buyer" authenticated blocked={false}/>);
   fireEvent.click(screen.getByRole('button',{name:'Message Brand'}));
   fixture.identity='other:session';fixture.epoch++;
   rerender(<ProductBrandConversationAction brandId="brand-id" actorId="other" authenticated blocked={false}/>);
   finish('old-thread'); await Promise.resolve();
   expect(fixture.navigate).not.toHaveBeenCalled();
 });
});
