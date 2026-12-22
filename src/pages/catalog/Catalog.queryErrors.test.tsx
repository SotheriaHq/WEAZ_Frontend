import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Catalog from './Catalog';

const mock = vi.hoisted(() => ({
  user: { id: 'test-owner', type: 'BRAND', brandDescription: 'Test fashion studio description', brandTags: ['test'], brandCountry: 'Nigeria' },
  drafts: { error: null as Error | null, data: undefined as unknown[] | undefined },
  deleted: { error: null as Error | null, data: undefined as unknown[] | undefined },
  refetch: vi.fn(),
  idle: {},
  collections: [],
  reviewFlags: { readEnabled: false },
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
    reviewFlags: mock.reviewFlags,
    displayData: mock.displayData,
  }),
}));
vi.mock('@/hooks/useSignedFileUrl', () => ({
  useSignedFileUrl: () => ({}),
}));
vi.mock('@/context/BrandPatchContext', () => ({
  useBrandPatchState: () => ({}),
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
  useBrandProfileQuery: () => mock.idle,
}));
vi.mock('@/components/catalog/OwnerCatalogMediaHeader', () => ({
  default: ({ profile }: { profile: { firstName: string } }) => <h1>{profile.firstName}</h1>,
}));
vi.mock('@/components/catalog/ProfileHeader', () => ({
  default: ({ profile }: { profile: { firstName: string } }) => <h1>{profile.firstName}</h1>,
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
    mock.drafts.error = null;
    mock.drafts.data = undefined;
    mock.deleted.error = null;
    mock.deleted.data = undefined;
  });

  afterEach(() => vi.unstubAllGlobals());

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
});
