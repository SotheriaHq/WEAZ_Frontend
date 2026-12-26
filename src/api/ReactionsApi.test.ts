import { describe, expect, it, vi } from 'vitest';
import { ReactionsApi } from './ReactionsApi';
const mocks = vi.hoisted(() => ({post:vi.fn(),get:vi.fn()}));
vi.mock('./httpClient', () => ({apiClient:mocks}));
describe('thread response contract', () => {
  it('unwraps the real global API envelope, preserving authoritative count and state', async () => {
    mocks.post.mockResolvedValueOnce({data:{statusCode:201,message:'Success',data:{threads:12,threaded:true,dislikes:2}}});
    expect(await ReactionsApi.toggleCollectionThread('fixture')).toEqual({threads:12,threaded:true,dislikes:2});
    expect(mocks.post).toHaveBeenCalledWith('/collections/fixture/reactions/thread',{},expect.anything());
    mocks.get.mockResolvedValueOnce({data:{statusCode:200,message:'Success',data:{threaded:true}}});
    expect(await ReactionsApi.getCollectionIsThreaded('fixture')).toEqual({threaded:true});
  });
  it('passes the queue session fence and stable event id to the transport', async () => {
    mocks.post.mockResolvedValueOnce({data:{threads:1,threaded:true}});
    const config = {_authScope: 42, _securityIdentity: 'fixture:session:1:User'};
    await ReactionsApi.toggleCollectionMediaThread('media-1', config, 'fixture-event');
    expect(mocks.post).toHaveBeenLastCalledWith('/collections/media/media-1/reaction/thread', {}, {...config, headers:{'x-client-event-id':'fixture-event'}});
  });
  it('rejects malformed mutation success rather than pretending the thread worked', async () => {
    mocks.post.mockResolvedValueOnce({data:{statusCode:200,message:'Success',data:{threads:undefined}}});
    await expect(ReactionsApi.toggleCollectionThread('fixture')).rejects.toThrow('Invalid thread mutation response');
  });
  it('accepts raw authoritative responses from backward-compatible endpoints', async () => {
    mocks.post.mockResolvedValueOnce({data:{threads:3,threaded:false}});
    expect(await ReactionsApi.toggleCollectionMediaThread('media-1')).toMatchObject({threads:3,threaded:false});
  });
});
