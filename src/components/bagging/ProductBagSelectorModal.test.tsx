import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BagStatus } from '@/api/StoreApi';
import ProductBagSelectorModal from './ProductBagSelectorModal';

const { addStandard } = vi.hoisted(() => ({ addStandard: vi.fn() }));
vi.mock('@/hooks/useBagging', () => ({ useBagging: () => ({ addStandard, loadingByProductId: {} }) }));
afterEach(() => { cleanup(); addStandard.mockReset(); });

const status = (available = true, stock = 3) => ({
  standard: { available, stock, requiresSize: true, requiresColor: true, sizes: ['M', 'L'], colors: ['Black', 'Blue'] },
  custom: { fittingState: 'COMPLETE' },
  ui: {},
}) as BagStatus;

describe('Bag Options storefront selections', () => {
  it('retains the selected size, asks for the missing color, and never auto-adds', () => {
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M' }} status={status()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Black' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Black' }));
    expect(addStandard).not.toHaveBeenCalled();
  });

  it('discards stale choices not present in available options', () => {
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'XL', selectedColor: 'Green' }} status={status()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Black' }).getAttribute('aria-pressed')).toBe('false');
    expect(addStandard).not.toHaveBeenCalled();
  });
});
