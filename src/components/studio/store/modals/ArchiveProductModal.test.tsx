import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ArchiveProductModal from './ArchiveProductModal';
import { getDefaultProductActions } from './ProductActionsMenu';

const mocks = vi.hoisted(() => ({
  archiveProduct: vi.fn(), unarchiveProduct: vi.fn(),
  success: vi.fn(), error: vi.fn(), warning: vi.fn(),
}));
vi.mock('@/api/ProductApi', () => ({ productApi: { archiveProduct: mocks.archiveProduct, unarchiveProduct: mocks.unarchiveProduct } }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error, warning: mocks.warning } }));
vi.mock('@/components/media/MediaRenderer', () => ({ default: () => null }));
vi.mock('@/components/loaders/MuseLoader', () => ({ MuseLoader: () => null }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function setup(publicationStatus = 'PUBLISHED') {
  const onArchived = vi.fn();
  const onClose = vi.fn();
  render(<ArchiveProductModal isOpen mode="unarchive" onArchived={onArchived} onClose={onClose} product={{ id: 'synthetic-product', name: 'Test garment', archivedAt: new Date().toISOString(), publicationStatus }} />);
  return { onArchived, onClose };
}

describe('archive restoration presentation', () => {
  it('describes private Draft and announces only a confirmed draft response', async () => {
    mocks.unarchiveProduct.mockResolvedValue({ publicationStatus: 'DRAFT', isActive: false });
    const { onArchived, onClose } = setup();
    expect(screen.getByText(/stay private until submitted and published again/i)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Restore Product/i }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('"Test garment" has been restored as a draft'));
    expect(mocks.unarchiveProduct).toHaveBeenCalledWith('synthetic-product');
    expect(onArchived).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it.each(['CHANGES_REQUESTED', 'REJECTED', 'REMOVED'])('preserves %s moderation truth', async status => {
    mocks.unarchiveProduct.mockResolvedValue({ publicationStatus: status, isActive: false });
    setup(status);
    expect(screen.getByText(/keeps its existing moderation status/i)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Restore Product/i }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('"Test garment" has been restored without changing its moderation status'));
  });
  it('reports an admin-locked restored Published record as unpublished pending admin authorization', async () => {
    mocks.unarchiveProduct.mockResolvedValue({ publicationStatus: 'PUBLISHED', isActive: false, moderationLocked: true });
    setup();
    expect(screen.getByText(/Existing moderation restrictions are retained/i)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Restore Product/i }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('"Test garment" has been restored, but remains unpublished pending admin authorization'));
  });
  it('does not falsely report a Draft for a stale published response', async () => {
    mocks.unarchiveProduct.mockResolvedValue({ publicationStatus: 'PUBLISHED', isActive: false });
    const { onArchived } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Restore Product/i }));
    await waitFor(() => expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining('draft status could not be confirmed')));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(onArchived).toHaveBeenCalledTimes(1);
  });
  it('retains the modal and exact error when the archive cannot safely be restored', async () => {
    mocks.unarchiveProduct.mockRejectedValue({ response: { data: { message: 'Archived draft cannot be safely restored' } } });
    const { onArchived, onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Restore Product/i }));
    expect(await screen.findByText('Archived draft cannot be safely restored')).toBeVisible();
    expect(onArchived).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
  it('never advertises restoring an archive as immediate public visibility', () => {
    const actions = getDefaultProductActions({ archivedAt: new Date().toISOString() });
    expect(actions.find(action => action.id === 'unarchive')?.description).toBe('Restore without publishing');
  });
});
