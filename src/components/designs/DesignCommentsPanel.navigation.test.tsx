import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import DesignCommentsPanel from './DesignCommentsPanel';

const mocks=vi.hoisted(()=>({viewer:'a',load:vi.fn(),dispatch:vi.fn(),join:vi.fn(),unsub:vi.fn(),toast:vi.fn()}));
vi.mock('react-redux',()=>({useSelector:(fn:(s:unknown)=>unknown)=>fn({user:{profile:{id:mocks.viewer},isAuthenticated:true}}),useDispatch:()=>mocks.dispatch}));
vi.mock('@/realtime',()=>({useRealtime:()=>({joinCollection:mocks.join,joinCollectionMedia:mocks.join,
  joinComment:mocks.join,onComment:()=>mocks.unsub,degraded:false})}));
vi.mock('@/query/queries',()=>({fetchUnifiedCollectionCommentsQuery:mocks.load,fetchCommentRepliesQuery:vi.fn(),
  invalidateCommentListQueries:vi.fn(),invalidateUnifiedCollectionCommentsQuery:vi.fn()}));
vi.mock('@/components/comments/CommentItem',()=>({default:({comment}:{comment:{content:string}})=><div>{comment.content}</div>}));
vi.mock('@/components/ui/CommentInput',()=>({default:()=>null}));
vi.mock('@/components/comments/LazyNativeEmojiPicker',()=>({default:()=>null}));
vi.mock('@/api/CommentsApi',()=>({CommentsApi:{create:vi.fn()}}));
vi.mock('@/lib/offlineComments',()=>({OfflineComments:{}}));
vi.mock('sonner',()=>({toast:{error:mocks.toast}}));

const result=(content?:string)=>({items:content?[{id:content,content,createdAt:'2027-01-01T00:00:00Z',replyCount:0}]:[],endCursor:null,hasNextPage:false});
const wrapper=({children}:{children:React.ReactNode})=><MemoryRouter><QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider></MemoryRouter>;
const panel=(collectionId:string)=><DesignCommentsPanel mediaId={collectionId+'-media'} collectionId={collectionId} boundedDesktopPaging showComposer={false}/>;

describe('Runway comments navigation',()=>{
  it('ignores a failed outgoing request and preserves the newly loaded look',async()=>{
    let reject!: (error: Error)=>void;
    mocks.load.mockReset().mockReturnValueOnce(new Promise((_resolve,fail)=>{reject=fail;})).mockResolvedValueOnce(result('New look comment'));
    const view=render(panel('old'),{wrapper});
    view.rerender(panel('new'));
    expect(await screen.findByText('New look comment')).toBeVisible();
    await act(async()=>{reject(new Error('Old navigation cancelled'));});
    expect(screen.queryByText('Could not load comments.')).not.toBeInTheDocument();
    expect(screen.getByText('New look comment')).toBeVisible();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
  it('remounts viewer-specific comment data instead of showing a previous account’s list state', async () => {
    mocks.viewer='a';
    mocks.load.mockReset().mockResolvedValueOnce(result('Old viewer comment')).mockResolvedValueOnce(result('New viewer comment'));
    const view=render(panel('same'),{wrapper});
    expect(await screen.findByText('Old viewer comment')).toBeVisible();
    mocks.viewer='b';view.rerender(panel('same'));
    expect(await screen.findByText('New viewer comment')).toBeVisible();
    expect(screen.queryByText('Old viewer comment')).not.toBeInTheDocument();
    mocks.viewer='a';
  });
  it('shows retry for a current load failure instead of a false empty thread',async()=>{
    mocks.load.mockReset().mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(result());
    render(panel('look'),{wrapper});
    expect(await screen.findByText('Could not load comments.')).toBeVisible();
    expect(screen.queryByText('No comments yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Retry comments'}));
    await waitFor(()=>expect(screen.getByText('No comments yet')).toBeVisible());
    expect(mocks.load.mock.calls[1][2]).toMatchObject({forceRefresh:true});
  });
});
