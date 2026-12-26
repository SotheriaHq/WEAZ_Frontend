import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BagStatus } from '@/api/StoreApi';
import ProductBagSelectorModal from './ProductBagSelectorModal';

const { addStandard, getProduct } = vi.hoisted(() => ({ addStandard: vi.fn(), getProduct: vi.fn() }));
vi.mock('@/api/ProductApi', () => ({ productApi: { getProduct } }));
vi.mock('@/api/httpClient', () => ({ getApiSessionScope: () => 1 }));
vi.mock('@/hooks/useBagging', () => ({ useBagging: () => ({ addStandard, loadingByProductId: {} }) }));
afterEach(() => { cleanup(); addStandard.mockReset(); getProduct.mockReset(); });
const inventory = (stock = 3) => ({ id: 'fixture', trackInventory: true, allowBackorders: false, variants: ['M', 'L'].flatMap(size => ['Black', 'Blue', 'Petroleum Teal'].map(color => ({ size, color, stock }))) });


const status = (available = true, stock = 3) => ({
  standard: { available, stock, requiresSize: true, requiresColor: true, sizes: ['M', 'L'], colors: ['Black', 'Blue'] },
  custom: { fittingState: 'COMPLETE' },
  ui: {},
}) as BagStatus;

describe('Bag Options storefront selections', () => {
  beforeEach(() => { getProduct.mockResolvedValue(inventory()); });
  it('restores an explicitly captured opener after the async selector opens from another focus', async () => {
    const opener=document.createElement('button');
    opener.textContent='Exact Bag It opener';
    document.body.append(opener);
    const onClose=vi.fn();
    const props={ product:{id:'fixture'}, status:status(), onClose, restoreFocusTo:opener };
    try {
      const view=render(<ProductBagSelectorModal isOpen {...props}/>);
      await waitFor(()=>expect(screen.getByRole('button',{name:'Close selector'})).toHaveFocus());
      fireEvent.keyDown(document,{key:'Escape'});
      expect(onClose).toHaveBeenCalledTimes(1);
      view.rerender(<ProductBagSelectorModal isOpen={false} {...props}/>);
      await waitFor(()=>expect(opener).toHaveFocus());
      expect(addStandard).not.toHaveBeenCalled();
    } finally { opener.remove(); }
  });
  it('retains the selected size, asks for the missing color, and never auto-adds', () => {
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M' }} status={status()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Black' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Black' }));
    expect(addStandard).not.toHaveBeenCalled();
  });

  it('uses the identical system selection treatment for sizes and descriptive or named colors, and bold system quantity', async () => {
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
    await waitFor(() => expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeEnabled());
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
    await waitFor(() => expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(addStandard).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Add to bag/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(addStandard).toHaveBeenCalledTimes(1);
    expect(addStandard).toHaveBeenCalledWith('fixture', { size: 'L', color: 'Blue', quantity: 2, classifyStockRejection: true });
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
  it('caps the exact selected one-piece SKU rather than aggregate stock', async () => {
    getProduct.mockResolvedValue(inventory(1));
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status(true, 12)} onClose={vi.fn()} />);
    await waitFor(() => expect(getProduct).toHaveBeenCalledWith('fixture', { freshInventory: true }));
    await act(async () => {});
    const plus = screen.getByRole('button', { name: 'Increase quantity' });
    expect(plus).toBeDisabled();
    fireEvent.click(plus);
    addStandard.mockResolvedValue(status());
    fireEvent.click(screen.getByRole('button', { name: /Add to bag/ }));
    await waitFor(() => expect(addStandard).toHaveBeenCalledWith('fixture', { size: 'M', color: 'Black', quantity: 1, classifyStockRejection: true }));
  });

  it('recovers a definitive stock rejection without treating the write as uncertain or retrying', async () => {
    addStandard.mockRejectedValue({ kind: 'BAG_STOCK_REJECTED', available: 1, message: 'Only 1 items available for the selected variant' });
    render(<ProductBagSelectorModal isOpen product={{ id: 'fixture', selectedSize: 'M', selectedColor: 'Black' }} status={status()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to bag/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 items available');
    expect(screen.queryByText(/check your Bag/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Add to bag/ })).toBeEnabled();
    expect(addStandard).toHaveBeenCalledTimes(1);
  });
});
