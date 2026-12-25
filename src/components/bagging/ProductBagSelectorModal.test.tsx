import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('uses the identical system selection treatment for sizes and descriptive or named colors, and bold system quantity', () => {
    const fixture = status();
    fixture.standard.colors = ['Petroleum Teal', 'Black'];
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Petroleum Teal' }} status={fixture} onClose={vi.fn()} />);
    const size = screen.getByRole('button', { name: 'M' });
    const teal = screen.getByRole('button', { name: 'Petroleum Teal' });
    const black = screen.getByRole('button', { name: 'Black' });
    expect(teal).toHaveAttribute('aria-pressed', 'true');
    expect(teal.className).toBe(size.className);
    expect(teal.className).toContain('bg-[var(--wiez-action-brand,#9333ea)]');
    expect(teal).not.toHaveClass('bg-rose-500');
    expect(black.className).not.toBe(size.className);
    fireEvent.click(black);
    expect(black.className).toBe(size.className);
    expect(teal).toHaveAttribute('aria-pressed', 'false');
    const quantity = screen.getByRole('button', { name: 'Decrease quantity' }).nextElementSibling!;
    expect(quantity).toHaveClass('font-bold', 'aru-price-current', 'tabular-nums');
    expect(quantity).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(quantity).toHaveTextContent('2');
    expect(addStandard).not.toHaveBeenCalled();
  });

  it('discards stale choices not present in available options', () => {
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'XL', selectedColor: 'Green' }} status={status()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Black' }).getAttribute('aria-pressed')).toBe('false');
    expect(addStandard).not.toHaveBeenCalled();
  });

  it('submits only the current size, color and bounded quantity after an explicit add', async () => {
    const onClose = vi.fn();
    addStandard.mockResolvedValue(status());
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status()} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'L' }));
    fireEvent.click(screen.getByRole('button', { name: 'Blue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(addStandard).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Add to bag/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(addStandard).toHaveBeenCalledTimes(1);
    expect(addStandard).toHaveBeenCalledWith('fixture', { size: 'L', color: 'Blue', quantity: 2 });
  });

  it.each([[false, 3], [false, 0]] as const)('blocks items the server marks unavailable even with valid options (%s, %s)', (available, stock) => {
    const onClose = vi.fn();
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status(available, stock)} onClose={onClose} />);
    const submit = screen.getByRole('button', { name: /Add to bag/ }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(addStandard).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('honors server standard availability when aggregate stock is zero', () => {
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status(true, 0)} onClose={vi.fn()} />);
    const submit = screen.getByRole('button', { name: /Add to bag/ }) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    expect(addStandard).not.toHaveBeenCalled();
  });

  it('keeps the selected options and blocks another add after an uncertain response', async () => {
    let reject: (reason: Error) => void = () => {};
    addStandard.mockReturnValue(new Promise((_resolve, rejectPromise) => { reject = rejectPromise; }));
    const onClose = vi.fn();
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status()} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'L' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to bag/ }));
    const pending = screen.getByRole('button', { name: /Add to bag/ }) as HTMLButtonElement;
    expect(pending.disabled).toBe(true);
    fireEvent.click(pending);
    await act(async () => reject(new Error('response lost')));
    expect(await screen.findByRole('alert')).toHaveTextContent('check your Bag');
    expect(screen.getByRole('button', { name: 'L' })).toHaveAttribute('aria-pressed', 'true');
    const blocked = screen.getByRole('button', { name: /Add to bag/ }) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    fireEvent.click(blocked);
    expect(addStandard).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
