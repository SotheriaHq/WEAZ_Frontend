import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketItem } from '@/types/market';
import { clearCachedMediaUrls } from '@/utils/mediaUrlCache';
import DesignViewModalContent from './DesignViewModalContent';

const mocks = vi.hoisted(() => ({
  viewer: { id: null as string | null },
  detail: vi.fn(),
  publicUrl: vi.fn(),
  privateUrl: vi.fn(),
  sourceUrl: vi.fn(),
  ensurePatch: vi.fn(),
  resolveConversation: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) => selector({
    user: { isAuthenticated: Boolean(mocks.viewer.id), profile: mocks.viewer.id ? { id: mocks.viewer.id, type: 'REGULAR' } : null },
    ui: { viewportWidth: 1280 },
  }),
}));
vi.mock('@/query/queries', () => ({
  fetchCollectionDetailQuery: mocks.detail,
  fetchActiveCustomOrderConfigurationQuery: vi.fn().mockResolvedValue(null),
  useSavedStatusQuery: () => ({}),
}));
vi.mock('@/api/BrandApi', () => ({ brandApi: {
  getPublicFileUrl: mocks.publicUrl,
  getPrivateSignedFileUrl: mocks.privateUrl,
  getSignedMediaSourceUrl: mocks.sourceUrl,
} }));
vi.mock('@/api/CommentsApi', () => ({ CommentsApi: {} }));
vi.mock('@/api/MessagingApi', () => ({ messagingApi: {} }));
vi.mock('@/lib/resolveExistingBrandConversation', () => ({ resolveExistingBrandConversation: mocks.resolveConversation }));
vi.mock('@/features/clipping/useClipTarget', () => ({ default: () => ({ toggleClip: vi.fn() }) }));
vi.mock('@/components/designs/DesignCommentsPanel', () => ({ default: () => null }));
vi.mock('@/features/bagging/BagFlowProvider', () => ({ useBagFlow: () => ({}) }));
vi.mock('@/context/BrandPatchContext', () => ({ useBrandPatchState: () => ({
  isPatchCapable: false, getPatched: () => false, isLoading: () => false,
  ensureStatus: mocks.ensurePatch, toggleStatus: vi.fn(),
}) }));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
vi.mock('@/components/ui/ThreadButton', () => ({ default: () => null }));
vi.mock('@/components/content-integrity/ReportContentButton', () => ({ default: () => null }));
vi.mock('@/components/bagging/BagPulseIcon', () => ({ default: () => null }));
vi.mock('@/components/custom-orders/LazyCustomOrderComposerPage', () => ({ default: () => null }));
vi.mock('@/components/ImageWithFallback', () => ({ default: ({ src, alt }: { src?: string; alt?: string }) => src ? <img src={src} alt={alt} /> : null }));

const first = 'https://media.example.invalid/front.webp';
const second = 'https://media.example.invalid/back.webp';
const third = 'https://media.example.invalid/left.webp';
const fixture = {
  id: 'm1', entityType: 'design', designId: 'design-a', collectionId: 'design-a',
  collectionTitle: 'SIT gallery fixture', brandId: 'brand-fixture', tags: [],
  media: { type: 'POST_IMAGE', url: first },
} as unknown as MarketItem;

const frame = (id: string, fileId?: string | null) => ({
  id, mediaType: 'POST_IMAGE',
  file: fileId ? { id: fileId, mimeType: 'image/webp' } : undefined,
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { resolve, promise };
};
const gallery = () => document.querySelector('.desktop-runway-gallery-frame') as HTMLElement;
const stage = () => within(gallery());
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
const prev = () => fireEvent.click(screen.getByRole('button', { name: 'Previous image' }));
const loadedSrc = () => gallery().querySelector('img')?.getAttribute('src');

function mount(item = fixture, preferredMediaId?: string, actionsExpanded = false) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (selected: MarketItem = item) => <QueryClientProvider client={client}><MemoryRouter>
    <DesignViewModalContent open item={selected} onClose={() => {}} preferredMediaId={preferredMediaId}
      embeddedPanel={{ target, commentsExpanded: false, actionsExpanded, detailsExpanded: false }} />
  </MemoryRouter></QueryClientProvider>;
  const rendered = render(view());
  return { ...rendered, change: (nextItem: MarketItem = item) => rendered.rerender(view(nextItem)), target };
}

describe('desktop Runway gallery exact-slot rendering', () => {
  beforeEach(() => {
    clearCachedMediaUrls();
    mocks.viewer.id = null;
    for (const mock of [mocks.detail, mocks.publicUrl, mocks.privateUrl, mocks.sourceUrl]) mock.mockReset();
    mocks.privateUrl.mockResolvedValue(null);
    mocks.sourceUrl.mockResolvedValue(null);
    mocks.detail.mockResolvedValue({ medias: [frame('m1', 'f1'), frame('m2', 'f2'), frame('m3', 'f3')] });
  });

  it('shows the seeded front, then truthful pending, then selected back independently of slow sibling', async () => {
    const back = deferred<string | null>();
    const side = deferred<string | null>();
    mocks.publicUrl.mockImplementation((id: string) => id === 'f2' ? back.promise : side.promise);
    const view = mount();

    expect(loadedSrc()).toBe(first);
    await screen.findByRole('button', { name: 'View image 3' });
    next();
    expect(screen.getByText('2 / 3')).toBeVisible();
    expect(stage().getByRole('status', { name: 'Loading design media' })).toBeVisible();
    expect(stage().queryByRole('img', { name: 'Media unavailable' })).toBeNull();
    expect(loadedSrc()).toBeUndefined();
    await act(async () => back.resolve(second));
    await waitFor(() => expect(loadedSrc()).toBe(second));
    expect(stage().queryByRole('status')).toBeNull();
    expect(gallery().querySelector('img')).toHaveClass('object-contain');
    // The slow third slot must not keep the resolved second slot behind a loader.
    expect(screen.getByRole('button', { name: 'View image 2' })).toHaveAttribute('aria-current', 'true');
    prev();
    expect(loadedSrc()).toBe(first);
    next();
    expect(loadedSrc()).toBe(second);
    expect(stage().queryByRole('status')).toBeNull();

    await act(async () => side.resolve(third));
    view.unmount();
    view.target.remove();

    const warm = mount();
    await screen.findByRole('button', { name: 'View image 3' });
    next();
    expect(loadedSrc()).toBe(second);
    expect(stage().queryByRole('status')).toBeNull();
    expect(mocks.publicUrl.mock.calls.filter(([id]) => id === 'f2')).toHaveLength(1);
    warm.unmount();
    warm.target.remove();
  }, 15_000);

  it.each(['m2', 'not-a-member'])('restores only a preferred media ID belonging to the current gallery (%s)', async (preferred) => {
    mocks.publicUrl.mockImplementation((id: string) => Promise.resolve(id === 'f2' ? second : third));
    const view = mount(fixture, preferred);
    await screen.findByRole('button', { name: 'View image 3' });
    const restored = preferred === 'm2';
    await waitFor(() => expect(loadedSrc()).toBe(restored ? second : first));
    expect(screen.getByRole('button', { name: restored ? 'View image 2' : 'View image 1' })).toHaveAttribute('aria-current', 'true');
    expect(mocks.publicUrl.mock.calls.some(([id]) => id === 'not-a-member')).toBe(false);
    view.unmount();
    view.target.remove();
  });

  it('labels genuinely missing or denied media unavailable and renders a real image failure', async () => {
    const deny = deferred<string | null>();
    mocks.detail.mockResolvedValue({ medias: [frame('m1', 'f1'), frame('m2', 'f2'), frame('m3'), frame('m4', 'f4')] });
    mocks.publicUrl.mockImplementation((id: string) => id === 'f2' ? deny.promise : Promise.resolve(third));
    const view = mount();
    await screen.findByRole('button', { name: 'View image 4' });
    next();
    expect(stage().getByRole('status', { name: 'Loading design media' })).toBeVisible();
    await act(async () => deny.resolve(null));
    expect(await stage().findByRole('img', { name: 'Media unavailable' })).toBeVisible();
    expect(mocks.privateUrl).not.toHaveBeenCalled();
    expect(mocks.publicUrl.mock.calls.filter(([id]) => id === 'f2')).toHaveLength(1);

    next();
    expect(stage().getByRole('img', { name: 'Media unavailable' })).toBeVisible();
    expect(stage().queryByRole('status')).toBeNull();
    next();
    expect(loadedSrc()).toBe(third);
    fireEvent.error(gallery().querySelector('img')!);
    expect(stage().getByRole('img', { name: 'Media unavailable' })).toBeVisible();
    view.unmount();
    view.target.remove();
  });

  it('ignores late prior-design resolution and never swaps back to its selection', async () => {
    const late = deferred<string | null>();
    const nextDesign = { ...fixture, id: 'new-m1', designId: 'design-b', collectionId: 'design-b',
      media: { ...fixture.media, url: third } };
    mocks.detail.mockImplementation((_client: unknown, designId: string) => Promise.resolve({
      medias: designId === 'design-a' ? [frame('m1', 'f1'), frame('m2', 'f2')] : [frame('new-m1', 'new-f1')],
    }));
    mocks.publicUrl.mockImplementation(() => late.promise);
    const view = mount();
    await screen.findByRole('button', { name: 'Next image' });
    next();
    expect(stage().getByRole('status')).toBeVisible();
    view.change(nextDesign);
    expect(loadedSrc()).toBe(third);
    await act(async () => late.resolve(second));
    expect(loadedSrc()).toBe(third);
    expect(screen.queryByRole('button', { name: 'View image 2' })).toBeNull();
    view.unmount();
    view.target.remove();
  });

  it('drops the old actor frame synchronously, rejects late private capability, and revalidates the new viewer', async () => {
    const latePrivate = deferred<string | null>();
    const fresh = deferred<{ medias: ReturnType<typeof frame>[] }>();
    mocks.viewer.id = 'actor-A';
    mocks.detail.mockResolvedValueOnce({ medias: [frame('m1', 'f1'), frame('m2', 'f2')] })
      .mockImplementationOnce(() => fresh.promise);
    mocks.publicUrl.mockResolvedValue(null);
    mocks.privateUrl.mockImplementation(() => latePrivate.promise);
    const view = mount();
    await screen.findByRole('button', { name: 'Next image' });
    next();
    await waitFor(() => expect(mocks.privateUrl).toHaveBeenCalledWith('f2'));

    // No old feed seed or private filmstrip may leak into the new actor render.
    await act(async () => {
      mocks.viewer.id = null;
      clearCachedMediaUrls();
      view.change();
    });
    expect(loadedSrc()).toBeUndefined();
    expect(stage().getByRole('status', { name: 'Loading design media' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'View image 2' })).toBeNull();
    await act(async () => latePrivate.resolve(second));
    expect(loadedSrc()).toBeUndefined();
    mocks.publicUrl.mockResolvedValue(third);
    await act(async () => fresh.resolve({ medias: [frame('m1', 'f1')] }));
    await waitFor(() => expect(loadedSrc()).toBe(third));
    expect(mocks.privateUrl).toHaveBeenCalledTimes(1);
    expect(mocks.detail).toHaveBeenLastCalledWith(expect.anything(), 'design-a', 'design', { forceRefresh: true });
    view.unmount();
    view.target.remove();
  });
  it('revalidates a private file for a different authenticated viewer even before epoch cleanup', async () => {
    mocks.viewer.id = 'actor-A';
    mocks.detail.mockResolvedValue({ medias: [frame('m1', 'f1'), frame('m2', 'f2')] });
    mocks.publicUrl.mockResolvedValue(null);
    mocks.privateUrl.mockResolvedValue(second);
    const view = mount();
    await screen.findByRole('button', { name: 'Next image' });
    next();
    await waitFor(() => expect(loadedSrc()).toBe(second));
    expect(mocks.privateUrl).toHaveBeenCalledWith('f2');
    mocks.privateUrl.mockResolvedValue(null);
    mocks.viewer.id = 'actor-B';
    view.change();
    expect(loadedSrc()).toBeUndefined();
    await screen.findByRole('button', { name: 'Next image' });
    next();
    expect(await stage().findByRole('img', { name: 'Media unavailable' })).toBeVisible();
    expect(mocks.privateUrl).toHaveBeenCalledWith('f2', { forceRefresh: true });
    expect(loadedSrc()).toBeUndefined();
    view.unmount();
    view.target.remove();
  });


  it('opens and dismisses the real guest Message Brand sign-in prompt without conversation lookup', async () => {
    mocks.publicUrl.mockResolvedValue(second);
    mocks.resolveConversation.mockClear();
    const view = mount(fixture, undefined, true);
    try {
      const message = screen.getByRole('button', { name: 'Message Brand' });
      expect(message).toBeEnabled();
      expect(screen.queryByRole('dialog', { name: 'Sign in to message this brand' })).toBeNull();
      message.focus();
      fireEvent.click(message);
      const prompt = await screen.findByRole('dialog', { name: 'Sign in to message this brand' }, { timeout: 5000 });
      // The real prompt enters with opacity 0 before its spring animation settles.
      // Finding the dialog only proves it mounted; wait for both controls to be visible.
      await waitFor(() => {
        expect(within(prompt).getByRole('button', { name: 'Sign In' })).toBeVisible();
        expect(within(prompt).getByRole('button', { name: 'Create Account' })).toBeVisible();
      }, { timeout: 5000 });
      expect(mocks.resolveConversation).not.toHaveBeenCalled();
      fireEvent.click(within(prompt).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sign in to message this brand' })).toBeNull());
      expect(message).toBeEnabled();
      expect(mocks.resolveConversation).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      view.target.remove();
    }
  }, 10_000);
});
