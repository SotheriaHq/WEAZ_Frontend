import { useRef, useState, type ReactElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BagComposerOverlay from '@/components/bagging/BagComposerOverlay';
import BagFittingsModal from '@/components/bagging/BagFittingsModal';
import ProductBagSelectorModal from '@/components/bagging/ProductBagSelectorModal';
import StaleFittingConfirmationModal from '@/components/bagging/StaleFittingConfirmationModal';
import CollectionCartPreviewModal from '@/components/collections/CollectionCartPreviewModal';
import PriceChangePreviewModal from '@/components/collections/PriceChangePreviewModal';
import DesignViewModalContent from '@/components/designs/DesignViewModalContent';
import ThreadListModal from '@/components/engagement/ThreadListModal';
import PrePublishConfirmModal from '@/components/modals/PrePublishConfirmModal';
import { NotificationsDropdown } from '@/components/notifications/NotificationsDropdown';
import EditProfileModal from '@/components/profile/EditProfileModal';
import ManageAccessModal from '@/components/profile/ManageAccessModal';
import ProfileHeaderQuickEditModal from '@/components/profile/ProfileHeaderQuickEditModal';
import ProfileImageModal from '@/components/profile/ProfileImageModal';
import OrderDetailsModal from '@/components/dashboard/OrderDetailsModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Modal from '@/components/ui/Modal';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import ImageCropModal from '@/components/upload/ImageCropModal';
import type { BagStatus } from '@/api/StoreApi';
import type { AuthUserDto } from '@/types/auth';
import type { MarketItem } from '@/types/market';

const pending = vi.hoisted(() => () => new Promise<never>(() => {}));

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) =>
    select({
      user: { isAuthenticated: true, profile: { id: 'viewer', type: 'REGULAR', role: 'User' } },
      ui: { viewportWidth: 1280 },
      notifications: {
        items: [], loadingList: false, unreadCount: 0, hasNextPage: false, endCursor: null, error: null,
      },
    }),
}));
vi.mock('@/features/notificationsSlice', () => ({
  deleteNotification: vi.fn(), fetchNotifications: vi.fn(), fetchUnreadCount: vi.fn(),
  markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn(),
}));
vi.mock('@/api/httpClient', () => ({
  apiClient: { get: pending, post: pending, patch: pending, put: pending, delete: pending },
  invalidateGetDedupe: vi.fn(),
  getApiSessionScope: () => 1,
  getApiSecurityIdentity: () => 'viewer:synthetic-session:0:User',
  subscribeAccessToken: () => () => undefined,
  refreshAccessToken: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/query/queries', () => ({
  fetchCollectionDetailQuery: pending,
  fetchActiveCustomOrderConfigurationQuery: vi.fn().mockResolvedValue({ id: 'configuration' }),
  useSavedStatusQuery: () => ({}),
}));
vi.mock('@/hooks/useBagging', () => ({ useBagging: () => ({ loadingByProductId: {} }) }));
vi.mock('@/features/bagging/BagFlowProvider', () => ({ useBagFlow: () => ({}) }));
vi.mock('@/features/clipping/useClipTarget', () => ({ default: () => ({ toggleClip: vi.fn() }) }));
vi.mock('@/context/BrandPatchContext', () => ({
  useBrandPatchState: () => ({
    isPatchCapable: false, getPatched: () => false, isLoading: () => false,
    ensureStatus: vi.fn(), toggleStatus: vi.fn(),
  }),
}));
vi.mock('@/context/ThemeContext', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
vi.mock('@/components/designs/DesignCommentsPanel', () => ({ default: () => null }));
vi.mock('@/components/ui/ThreadButton', () => ({ default: () => null }));
vi.mock('@/components/content-integrity/ReportContentButton', () => ({ default: () => null }));
vi.mock('@/components/custom-orders/LazyCustomOrderComposerPage', () => ({
  default: () => <button>Composer field</button>,
}));
vi.mock('react-easy-crop', () => ({ default: () => null }));

const noop = () => undefined;
const bagStatus = {
  productId: 'p', canBag: true, bagMode: 'STANDARD_ONLY',
  standard: { available: true, alreadyBagged: false, requiresSize: false, requiresColor: false, sizes: [], colors: [], quantity: 0, stock: 3 },
  custom: { available: false, alreadyBagged: false, requiredMeasurementKeys: [], requiredFreeformPointIds: [], missingMeasurementKeys: [] },
  ui: { disabledReason: null },
} as unknown as BagStatus;
const design = {
  id: 'design', entityType: 'design', designId: 'design', collectionId: 'design',
  collectionTitle: 'Fixture', brandId: 'brand', tags: [],
  media: { type: 'POST_IMAGE', url: 'https://media.example.invalid/front.webp' },
} as unknown as MarketItem;
const file = new File(['x'], 'photo.png', { type: 'image/png' });
const user = { id: 'viewer', type: 'BRAND', firstName: 'Synthetic', lastName: 'Viewer', email: 'viewer@example.test' } as unknown as AuthUserDto;

type Case = [string, (open: boolean, close: () => void) => ReactElement];

const NotificationsCase = ({ open, close }: { open: boolean; close: () => void }) => {
  const anchorRef = useRef<HTMLElement | null>(null);
  return <NotificationsDropdown open={open} onClose={close} anchorRef={anchorRef} />;
};

const cases: Case[] = [
  ['BagFittingsModal', (open, close) => <BagFittingsModal isOpen={open} product={{ id: 'p', name: 'Dress' }} status={bagStatus} onClose={close} />],
  ['ProductBagSelectorModal', (open, close) => <ProductBagSelectorModal isOpen={open} product={{ id: 'p', name: 'Dress' }} status={bagStatus} onClose={close} />],
  ['CollectionCartPreviewModal', (open, close) => <CollectionCartPreviewModal isOpen={open} collection={{ id: 'c', title: 'Capsule' }} previewData={null} onAddToCart={noop} onClose={close} />],
  ['PriceChangePreviewModal', (open, close) => <PriceChangePreviewModal isOpen={open} productName="Dress" currentPrice={1} newPrice={2} affectedCollections={[]} onConfirm={noop} onClose={close} />],
  ['DesignViewModal', (open, close) => <DesignViewModalContent open={open} item={design} onClose={close} />],
  ['ThreadListModal', (open, close) => <ThreadListModal open={open} contentId="c" contentType="COLLECTION" onClose={close} />],
  ['PrePublishConfirmModal', (open, close) => (
    <PrePublishConfirmModal isOpen={open} onClose={close} onConfirm={pending} onEdit={noop}
      summary={{ title: 'Look', visibility: 'PUBLIC', type: 'EVERYBODY', tags: [], mediaCount: 1, videoCount: 0 }} />
  )],
  ['NotificationsDropdown', (open, close) => <NotificationsCase open={open} close={close} />],
  ['EditProfileModal', (open, close) => <EditProfileModal isOpen={open} user={user} brandProfile={null} onClose={close} onSaved={noop} />],
  ['ManageAccessModal', (open, close) => <ManageAccessModal open={open} collectionId="c" onClose={close} />],
  ['ProfileHeaderQuickEditModal', (open, close) => (
    <ProfileHeaderQuickEditModal open={open} initialValues={{ brandFullName: 'Atelier', brandTags: [] }} onSubmit={pending} onClose={close} />
  )],
  ['ProfileImageModal', (open, close) => <ProfileImageModal open={open} src="https://media.example.invalid/a.webp" onClose={close} />],
  ['OrderDetailsModal', (open, close) => <OrderDetailsModal isOpen={open} orderId="o" brandId="b" onClose={close} onStatusUpdate={noop} />],
  ['BagComposerOverlay', (open, close) => <BagComposerOverlay configurationId={open ? 'configuration' : null} onClose={close} />],
  ['StaleFittingConfirmationModal', (open, close) => (
    <StaleFittingConfirmationModal isOpen={open} product={{ id: 'p', name: 'Dress' }} status={bagStatus} onUpdateFittings={noop} onContinue={noop} onClose={close} />
  )],
  ['ConfirmDialog', (open, close) => <ConfirmDialog open={open} onConfirm={noop} onCancel={close} />],
  ['ImageCropModal', (open, close) => <ImageCropModal open={open} file={open ? file : null} aspect={1} title="Crop" onConfirm={noop} onClose={close} />],
];

const Host = ({ build, onClose }: { build: Case[1]; onClose: () => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Opener</button>
      {build(open, () => { onClose(); setOpen(false); })}
    </>
  );
};

const mount = (node: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );

const settle = () => act(async () => { await Promise.resolve(); });
const dialog = () => document.querySelector('[role="dialog"]');

beforeEach(() => {
  vi.spyOn(window.history, 'back').mockImplementation(noop);
  URL.createObjectURL = vi.fn(() => 'blob:fixture');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('dialog focus and Escape', () => {
  it.each(cases)('%s takes focus, closes once on Escape and returns focus', async (_name, build) => {
    const onClose = vi.fn();
    mount(<Host build={build} onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(dialog()).not.toBeNull());
    await settle();
    expect(dialog()!.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(opener).toHaveFocus();
  });

  it('closes nested dialogs one at a time and returns focus step by step', async () => {
    const Nested = () => {
      const [parent, setParent] = useState(false);
      const [child, setChild] = useState(false);
      return (
        <>
          <button onClick={() => setParent(true)}>Opener</button>
          <Modal open={parent} onClose={() => setParent(false)} title="Parent">
            <button onClick={() => setChild(true)}>Delete</button>
          </Modal>
          <ConfirmDialog open={child} title="Child" onConfirm={noop} onCancel={() => setChild(false)} />
        </>
      );
    };
    mount(<Nested />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    fireEvent.click(opener);
    const remove = await screen.findByRole('button', { name: 'Delete' });
    await settle();
    remove.focus();
    fireEvent.click(remove);
    await screen.findByRole('dialog', { name: 'Child' });
    await settle();
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await settle();
    expect(screen.queryByRole('dialog', { name: 'Child' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Parent' })).toBeInTheDocument();
    expect(remove).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener).toHaveFocus();
  });

  it('stacks portals opened in one commit with the inner one on top', async () => {
    mount(
      <OverlayPortal>
        <div data-testid="outer">
          <OverlayPortal><div data-testid="inner" /></OverlayPortal>
        </div>
      </OverlayPortal>,
    );
    const outer = screen.getByTestId('outer');
    const inner = screen.getByTestId('inner');
    expect(outer.compareDocumentPosition(inner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not cancel a confirmation while its action is running', async () => {
    const onCancel = vi.fn();
    mount(<ConfirmDialog open isLoading onConfirm={noop} onCancel={onCancel} />);
    await settle();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('leaves Escape alone when a control inside the dialog already used it', async () => {
    const onClose = vi.fn();
    mount(
      <Modal open onClose={onClose} title="Form">
        <input aria-label="Search" onKeyDown={(event) => event.preventDefault()} />
      </Modal>,
    );
    await settle();
    fireEvent.keyDown(screen.getByLabelText('Search'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not pull focus back when the user has already moved on', async () => {
    const Page = () => {
      const [open, setOpen] = useState(true);
      return (
        <>
          <input aria-label="Elsewhere" onFocus={() => setOpen(false)} />
          <ConfirmDialog open={open} onConfirm={noop} onCancel={() => setOpen(false)} />
        </>
      );
    };
    mount(<Page />);
    await settle();
    const elsewhere = screen.getByLabelText('Elsewhere');
    act(() => elsewhere.focus());
    await settle();
    expect(elsewhere).toHaveFocus();
  });
});
