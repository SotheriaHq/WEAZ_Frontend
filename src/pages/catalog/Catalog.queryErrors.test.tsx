import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Catalog from './Catalog';
import { ProfileRouteProvider } from '@/context/ProfileRouteContext';
import { createPublishTask, savePublishTasks, updatePublishTask } from '@/utils/publishTracker';

const mock = vi.hoisted(() => ({
  user: { id: 'test-owner', type: 'BRAND', brandDescription: 'Test fashion studio description', brandTags: ['test'], brandCountry: 'Nigeria', storeId: undefined as string | undefined },
  drafts: { error: null as Error | null, data: undefined as unknown[] | undefined },
  deleted: { error: null as Error | null, data: undefined as unknown[] | undefined },
  refetch: vi.fn(),
  idle: {},
  collections: [] as Array<Record<string, unknown>>,
  fetchCollections: vi.fn(async () => undefined),
  reviewFlags: { readEnabled: false },
  visitor: { data: undefined as Record<string, unknown> | undefined, isPending: false },
  lifecycleReviews: vi.fn(),
  displayData: { brandName: 'Test Studio', username: 'test-studio' },
  dispatch: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mock.dispatch,
  useSelector: () => false,
}));
vi.mock('@/hooks/UseBrandHook', () => ({
  useBrandProfile: () => ({
    user: mock.user,
    collections: mock.collections,
    fetchCollections: mock.fetchCollections,
    reviewFlags: mock.reviewFlags,
    displayData: mock.displayData,
  }),
}));
vi.mock('@/hooks/useSignedFileUrl', () => ({
  useSignedFileUrl: () => ({}),
}));
vi.mock('@/context/BrandPatchContext', () => ({
  useBrandPatchState: () => ({getPatched:()=>false,isLoading:()=>false,ensureStatus:vi.fn(),toggleStatus:vi.fn()}),
}));
vi.mock('@/lib/brandAccess', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/brandAccess')>(),
  canManageCatalog: (user: { type?: string }) => user.type === 'BRAND',
}));
vi.mock('@/query/queries', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/query/queries')>(),
  refreshOwnerCatalogQueries: vi.fn(),
  useStoreStatusQuery: () => mock.idle,
  useBrandCollectionsQuery: (filters: { onlyDeleted?: boolean }) =>
    filters.onlyDeleted ? mock.deleted : mock.idle,
  useMyDraftCollectionsQuery: () => ({ ...mock.drafts, refetch: mock.refetch }),
  useBrandPrivateAccessStatesQuery: () => mock.idle,
  useBrandProfileQuery: () => mock.visitor,
}));
vi.mock('@/api/ReviewApi', () => ({ default: { getBrandReviews: (...args: unknown[]) => mock.lifecycleReviews(...args) } }));
vi.mock('@/components/catalog/OwnerCatalogMediaHeader', () => ({
  default: ({ profile }: { profile: { firstName: string } }) => <h1>{profile.firstName}</h1>,
}));
vi.mock('@/components/catalog/ProfileHeader', () => ({
  default: ({ profile }: { profile: { firstName: string } }) => <h1>{profile.firstName}</h1>,
}));
vi.mock('@/components/profile/CollectionsGrid', () => ({
  default: ({ collections }: { collections: Array<{ id: string; title: string; itemCount?: number }> }) => <div>{collections.map(entry => (
    <article key={entry.id} data-testid="catalog-card" data-id={entry.id}>{entry.title}: {entry.itemCount ?? 0}</article>
  ))}</div>,
}));
vi.mock('@/components/profile/ProfileHeaderQuickEditModal', () => ({ default: () => null }));
vi.mock('@/components/qr/BrandQrModal', () => ({ default: () => null }));
vi.mock('@/components/profile/ProfileImageModal', () => ({ default: () => null }));
vi.mock('@/pages/placeholders/ComingSoon', () => ({
  default: ({ title }: { title: string }) => <output>{title}</output>,
}));

describe('signed-in Catalog initial list failures', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn((media: string) => ({
      matches: false,
      media,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    mock.user.type = 'BRAND';
    mock.user.storeId = undefined;
    mock.visitor = { data: undefined, isPending: false };
    mock.lifecycleReviews.mockReset();
    mock.collections = [];
    savePublishTasks([]);
    mock.drafts.error = null;
    mock.drafts.data = undefined;
    mock.deleted.error = null;
    mock.deleted.data = undefined;
  });

  afterEach(() => { savePublishTasks([]); vi.unstubAllGlobals(); });

  it.each([['Drafts', 'drafts'], ['Deleted', 'deleted']] as const)(
    'keeps the %s view mounted on initial error and recovers after successful data',
    (visibility, query) => {
      mock[query].error = new Error('Synthetic unavailable response');
      const client = new QueryClient();
      const page = () => (
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[`/profile?tab=Content&visibility=${visibility}`]}>
            <Catalog />
          </MemoryRouter>
        </QueryClientProvider>
      );
      const view = render(page());
      expect(screen.getByRole('heading', { name: 'Test Studio' })).toBeInTheDocument();
      expect(screen.getByText('Connection Issue')).toBeInTheDocument();

      mock[query].error = null;
      mock[query].data = [];
      view.rerender(page());
      expect(screen.queryByText('Connection Issue')).not.toBeInTheDocument();
    },
  );

  it('distinguishes unmatched draft search from a genuinely empty draft list', async () => {
    const row = (id: string, title: string) => ({
      id, title, name: title, description: 'Synthetic draft', ownerId:'test-owner',
      publicationStatus:'DRAFT', status:'DRAFT', createdAt:'2026-12-24T00:00:00Z',
      updatedAt:'2026-12-24T00:00:00Z',
    });
    mock.drafts.data = [row('draft-one', 'Cotton test'), row('draft-two', 'Linen test')];
    const client = new QueryClient();
    const page = () => <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/profile?tab=Content&visibility=Drafts']}><Catalog /></MemoryRouter>
    </QueryClientProvider>;
    const view = render(page());
    expect(await screen.findByText('Cotton test: 0')).toBeVisible();
    expect(screen.getByText('Linen test: 0')).toBeVisible();
    const search = screen.getByPlaceholderText('Filter designs by title or description...');
    fireEvent.change(search, { target: { value: 'Cotton test' } });
    expect(screen.getByText('Cotton test: 0')).toBeVisible();
    expect(screen.queryByText('Linen test: 0')).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'does not match' } });
    expect(screen.getByText('No matching drafts')).toBeVisible();
    expect(screen.getByText('Try another title or description, or clear your search to see all drafts.')).toBeVisible();
    expect(screen.queryByText("You don't have any unfinished designs.")).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getAllByTestId('catalog-card')).toHaveLength(2);
    view.unmount();
    mock.drafts.data = [];
    render(page());
    expect(await screen.findByText('No drafts')).toBeVisible();
    expect(screen.getByText("You don't have any unfinished designs.")).toBeVisible();
  });

  it('does not surface background owner list failures on the standard public view', () => {
    mock.drafts.error = new Error('Synthetic unavailable drafts');
    mock.deleted.error = new Error('Synthetic unavailable deleted designs');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/profile']}>
          <Catalog />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Test Studio' })).toBeInTheDocument();
    expect(screen.queryByText('Connection Issue')).not.toBeInTheDocument();
  });
  it('replaces the local Review card in the same render when the real design and late canonical ID arrive, preserving unrelated same-title designs', async () => {
    const task = createPublishTask({ title:'Same title', ownerId:'test-owner', kind:'publish', entity:'design', visibility:'PUBLIC' });
    const client = new QueryClient();
    const page = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/profile?tab=Content&visibility=in-review']}>
          <Catalog />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const view = render(page());
    expect(await screen.findByText('Same title: 0')).toBeVisible();
    const row = (id:string) => ({id, title:'Same title', name:'Same title', ownerId:'test-owner', isPublic:true, visibility:'PUBLIC', publicationStatus:'IN_REVIEW', status:'IN_REVIEW', createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(), itemCount:4});
    mock.collections = [row('canonical-design'), row('different-design')];
    act(() => { updatePublishTask(task.id, { status:'finalizing', designId:'canonical-design', progress:100 }, { ownerId:'test-owner' }); view.rerender(page()); });
    await waitFor(() => expect(screen.getAllByTestId('catalog-card')).toHaveLength(2));
    expect(screen.getAllByText('Same title: 4')).toHaveLength(2);
    expect(screen.queryByText('Same title: 0')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('catalog-card').map(card => card.getAttribute('data-id'))).toEqual(['canonical-design','different-design']);
  });

  const canonicalId='11111111-1111-4111-8111-111111111111';
  const resolvedOwnerId='22222222-2222-4222-8222-222222222222';
  const list={items:[{id:'standard-review',rating:3,verifiedPurchase:true,satisfaction:'NONE',targetType:'PRODUCT',reviewText:'Standard feedback',status:'APPROVED',reviewerId:'',createdAt:'2026-12-24T01:00:00Z'},{id:'custom-review',rating:3,verifiedPurchase:true,satisfaction:'NONE',targetType:'DESIGN',reviewText:'Custom feedback',status:'APPROVED',reviewerId:'',createdAt:'2026-12-24T02:00:00Z'}],
    summary:{averageRating:3,reviewCount:2,ratingBreakdown:{1:0,2:0,3:2,4:0,5:0},satisfactionDistribution:{NONE:2,ANGRY:0,SAD:0,OKAY:0,HAPPY:0,EXCITED:0}},nextCursor:null};

  it('owner Profile Reviews uses the selected canonical brand and lifecycle endpoint even when legacy read is disabled',async()=>{
    mock.user.storeId=canonicalId;
    mock.lifecycleReviews.mockResolvedValue(list);
    render(<QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/profile?tab=Reviews']}><Catalog/></MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('2 verified reviews')).toBeVisible();
    expect(screen.getByText('Standard feedback')).toBeVisible();
    expect(screen.getByText('Custom feedback')).toBeVisible();
    expect(mock.lifecycleReviews).toHaveBeenCalledWith(canonicalId,{limit:20},'test-owner');
    expect(screen.queryByText('No reviews yet')).not.toBeInTheDocument();
  });

  it('visitor Profile Reviews waits for the resolved profile owner ID and never sends the raw route alias',async()=>{
    mock.user.type='REGULAR';
    mock.visitor={data:{id:resolvedOwnerId,brandFullName:'Public atelier',description:'Public fashion studio',tags:[],contactInfo:{},socialLinks:{},country:'Nigeria',state:'Lagos',city:'Ikeja',logoImage:null,bannerImage:null},isPending:false};
    mock.lifecycleReviews.mockResolvedValue(list);
    render(<QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/brand/atelier-slug?tab=Reviews']}>
        <ProfileRouteProvider profileId="atelier-slug" defaultTab="Reviews"><Catalog/></ProfileRouteProvider>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('2 verified reviews')).toBeVisible();
    expect(mock.lifecycleReviews).toHaveBeenCalledWith(resolvedOwnerId,{limit:20},'test-owner');
    expect(mock.lifecycleReviews).not.toHaveBeenCalledWith('atelier-slug',expect.anything(),expect.anything());
    expect(screen.queryByRole('button',{name:'Edit'})).not.toBeInTheDocument();
  });

});
