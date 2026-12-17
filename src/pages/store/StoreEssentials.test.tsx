import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import StoreEssentials from './StoreEssentials';

vi.mock('react-redux', () => ({ useSelector: () => undefined }));
vi.mock('@/api/StoreApi', () => ({
  getStoreStatus: vi.fn().mockResolvedValue({ isSetupComplete: false }),
  getStoreWizardPrefill: vi.fn().mockResolvedValue({ brand: { description: 'Fixture brand.' } }),
  updateStoreProfile: vi.fn(),
}));

describe('Store Essentials tag layout', () => {
  it('changes a long tag’s paint only, keeping the preview in one scrollable row', async () => {
    render(<MemoryRouter><StoreEssentials /></MemoryRouter>);
    const tile = await screen.findByRole('button', { name: 'Bespoke / Made-to-measure' });
    const preview = screen.getByRole('region', { name: 'Selected tag preview' });
    const expectStableTile = () => {
      expect(tile).toHaveClass('border', 'min-w-0', 'px-4', 'py-3.5', 'transition-colors');
      expect(tile.className).not.toMatch(/scale|translate|transition-all/);
    };
    expectStableTile();
    expect(preview).toHaveClass('h-8', 'overflow-x-auto', 'whitespace-nowrap');
    expect(tile).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(tile);
    expectStableTile();
    expect(tile).toHaveAttribute('aria-pressed', 'true');
    expect(preview).toHaveAttribute('tabindex', '0');
    expect(preview).toHaveTextContent('Bespoke / Made-to-measure');
    expect(preview).toHaveClass('h-8', 'overflow-x-auto', 'whitespace-nowrap');

    fireEvent.click(tile);
    expectStableTile();
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    expect(preview).not.toHaveAttribute('tabindex');
    expect(preview).toHaveTextContent('Select niches above to preview tags');
  });
});
