import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CommentItem from './CommentItem';
import type { CommentV2Dto } from '@/types/comments';

const f = vi.hoisted(() => ({id:'a', scope:1, toggle:vi.fn()}));
vi.mock('react-redux', () => ({useSelector:(selector:(s:unknown)=>unknown) => selector({user:{isAuthenticated:true,profile:{id:f.id}}})}));
vi.mock('@/api/httpClient', () => ({getApiSecurityIdentity:()=>`${f.id}:session:1:User`,getApiSessionScope:()=>f.scope}));
vi.mock('@/api/CommentsApi', () => ({CommentsApi:{toggleThread:f.toggle}}));
vi.mock('@/realtime', () => ({useRealtime:()=>({onComment:()=>()=>{},joinComment:()=>{}})}));
vi.mock('@/components/media/MediaRenderer', () => ({default:()=>null}));
const comment:CommentV2Dto = {id:'fixture',userId:'author',user:{id:'author',username:'author'},targetType:'COLLECTION_MEDIA',targetId:'media',contentSanitized:'Test',depth:0,threadCount:1,replyCount:0,createdAt:'2026-12-23T00:00:00Z',updatedAt:'2026-12-23T00:00:00Z',isThreadedByMe:true};
const panel = (onThread = vi.fn()) => <MemoryRouter><CommentItem comment={comment} onThread={onThread}/></MemoryRouter>;
describe('comment like viewer changes', () => {
  beforeEach(()=>{f.id='a';f.scope=1;f.toggle.mockReset();});
  it('never leaves the previous account’s liked state active', () => {
    const view=render(panel());
    expect(screen.getByRole('button',{name:'Unthread this comment'})).toBeVisible();
    f.id='b';f.scope++;
    view.rerender(panel());
    expect(screen.getByRole('button',{name:'Thread this comment'})).toBeVisible();
  });
  it('ignores an outgoing mutation completion once the session changes', async () => {
    let finish!: (value:{threaded:boolean;threadCount:number})=>void;
    f.toggle.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    const onThread=vi.fn();
    const view=render(panel(onThread));
    fireEvent.click(screen.getByRole('button',{name:'Unthread this comment'}));
    expect(f.toggle).toHaveBeenCalledWith('fixture',{_securityIdentity:'a:session:1:User',_authScope:1});
    f.id='b';f.scope++;
    view.rerender(panel(onThread));
    await act(async()=>finish({threaded:true,threadCount:5}));
    expect(screen.getByRole('button',{name:'Thread this comment'})).toBeVisible();
    expect(onThread).not.toHaveBeenCalled();
  });
});
