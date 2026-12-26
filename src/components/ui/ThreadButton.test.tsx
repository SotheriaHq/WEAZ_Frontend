import { configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReactionsApi } from '@/api/ReactionsApi';
import engagement, { setEngagementState } from '@/features/engagementSlice';
import ThreadButton from './ThreadButton';

const { threadEvent, actor } = vi.hoisted(() => ({
  actor: { identity: 'shopper-one:session:1:User' as string | null, scope: 1 },
  threadEvent: {
    listener: null as null | ((event: {
      contentType: string; contentId: string; threadCount: number;
    }) => void),
  },
}));

vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => actor.identity,
  getApiSessionScope: () => actor.scope,
  subscribeAccessToken: () => () => {},
}));
vi.mock('@/realtime', () => ({
  useRealtime: () => ({
    joinCollection: vi.fn(),
    joinCollectionMedia: vi.fn(),
    onThread: (_type: string, _id: string, listener: typeof threadEvent.listener) => {
      threadEvent.listener = listener;
      return () => { threadEvent.listener = null; };
    },
  }),
}));

vi.mock('@/api/ReactionsApi', () => ({
  ReactionsApi: { toggleCollectionMediaThread: vi.fn() },
}));
vi.mock('@/query/queries', () => ({
  useThreadedStatusQuery: () => ({ isLoading: false }),
}));
vi.mock('@/components/engagement/ThreadListModal', () => ({
  default: ({ open }: { open: boolean }) => open ? <div role="dialog">Thread list</div> : null,
}));

const content = { contentType: 'COLLECTION_MEDIA', contentId: 'artwork-1' } as const;
type FixtureUserState = { isAuthenticated: boolean; profile: { id: string } };
function makeStore() {
  return configureStore({
    reducer: {
      engagement,
      user: (state: FixtureUserState = { isAuthenticated: true, profile: { id: 'shopper-one' } }, action: UnknownAction): FixtureUserState =>
        action.type === 'test/switchViewer' ? { ...state, profile: { id: 'shopper-two' } } : state,
    },
  });
}

function fixture(store: ReturnType<typeof makeStore>, count: number, initialThreaded = false) {
  return (
    <Provider store={store}>
      <ThreadButton {...content} variant="runway" initialCount={count} initialThreaded={initialThreaded} />
    </Provider>
  );
}

describe('Catalog Thread control', () => {
  it.each([[0, '0 threads'], [1, '1 thread'], [1234, '1.2K threads'], [15400, '15K threads']])('labels %i as %s', (count, label) => {
    render(
      <Provider store={makeStore()}>
        <ThreadButton {...content} variant="catalog" initialCount={count} initialThreaded={false} />
      </Provider>,
    );
    const button = screen.getByRole('button', { name: `View ${count} ${count === 1 ? 'thread' : 'threads'}` });
    expect(button).toHaveTextContent(label);
    fireEvent.click(button);
    expect(screen.getByRole('dialog')).toHaveTextContent('Thread list');
  });
});

describe('Runway Thread control', () => {
  beforeEach(() => { vi.clearAllMocks(); actor.identity = 'shopper-one:session:1:User'; actor.scope = 1; localStorage.clear(); });

  it.each([0, 1, 2, 40])('uses a single correctly pluralized count label for %i', (count) => {
    render(fixture(makeStore(), count));
    const text = `${count} ${count === 1 ? 'thread' : 'threads'}`;
    const button = screen.getByRole('button', { name: `View ${text}` });
    expect(button).toHaveTextContent(text);
    expect(button).toHaveClass('thread-count-btn');
    expect(button.querySelector('.thread-runway-count__number')).toHaveTextContent(String(count));
    fireEvent.click(button);
    expect(screen.getByRole('dialog')).toHaveTextContent('Thread list');
  });

  it('spins the glyph only, preserves one count node across 9→10, and survives stale refetch/remount', async () => {
    const toggle = vi.mocked(ReactionsApi.toggleCollectionMediaThread);
    let confirm: ((count: number) => void) | undefined;
    toggle.mockReturnValueOnce(new Promise((resolve) => {
      confirm = (threads) => resolve({ threads, threaded: true, dislikes: 0 });
    }));
    const store = makeStore();
    const initial = render(fixture(store, 9));
    const count = screen.getByRole('button', { name: 'View 9 threads' });
    const number = count.querySelector('.thread-runway-count__number');
    const icon = screen.getByTestId('thread-activity-indicator');
    expect(icon).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Thread' }));

    expect(toggle).toHaveBeenCalledWith('artwork-1', { _securityIdentity: actor.identity, _authScope: actor.scope });
    expect(screen.getByRole('button', { name: 'View 10 threads' })).toBe(count);
    expect(count.querySelector('.thread-runway-count__number')).toBe(number);
    expect(count.className).toBe('thread-count-btn');
    expect(icon).toHaveClass('thread-activity-indicator--runway', 'thread-activity-indicator--adding');
    expect(icon).not.toContainElement(count);
    expect(screen.getByRole('button', { name: 'Unthread' })).toHaveAttribute('aria-pressed', 'true');

    // The feed may refresh its Redux snapshot with the pre-interaction values.
    act(() => store.dispatch(setEngagementState({ ...content, threadCount: 9, threadedByMe: false })));
    initial.rerender(fixture(store, 8));
    expect(screen.getByRole('button', { name: 'View 10 threads' })).toBe(count);
    expect(icon).toHaveAttribute('data-active', 'true');
    await act(async () => confirm?.(10));
    initial.unmount();

    render(fixture(store, 9));
    expect(screen.getByRole('button', { name: 'Unthread' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'View 10 threads' })).toBeInTheDocument();
    act(() => threadEvent.listener?.({ ...content, threadCount: 11 }));
    expect(screen.getByRole('button', { name: 'View 11 threads' })).toBeInTheDocument();
    expect(screen.getByTestId('thread-activity-indicator')).toHaveAttribute('data-active', 'true');

    act(() => { store.dispatch({ type: 'test/switchViewer' }); });
    expect(screen.getByRole('button', { name: 'Thread' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not queue a failed old-account reaction after a switch', async () => {
    let reject!: (error: Error) => void;
    vi.mocked(ReactionsApi.toggleCollectionMediaThread).mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }));
    const store = makeStore();
    render(fixture(store, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Thread' }));
    act(() => { actor.identity = 'shopper-two:session:1:User'; actor.scope++; store.dispatch({ type: 'test/switchViewer' }); });
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      await act(async () => reject(new Error('offline')));
      expect(localStorage.getItem('offline_thread_queue_v1')).toBeNull();
    } finally { online.mockRestore(); }
  });

  it('unthreads from one to zero and animates only the glyph', async () => {
    const toggle = vi.mocked(ReactionsApi.toggleCollectionMediaThread);
    toggle.mockResolvedValueOnce({ threads: 0, threaded: false, dislikes: 0 });
    render(fixture(makeStore(), 1, true));
    const count = screen.getByRole('button', { name: 'View 1 thread' });
    fireEvent.click(screen.getByRole('button', { name: 'Unthread' }));
    expect(screen.getByRole('button', { name: 'View 0 threads' })).toBe(count);
    expect(count.className).toBe('thread-count-btn');
    expect(screen.getByTestId('thread-activity-indicator')).toHaveClass('thread-activity-indicator--removing');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thread' })).toHaveAttribute('aria-busy', 'false'));
  });
});
