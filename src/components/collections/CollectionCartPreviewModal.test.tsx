import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CollectionCartPreviewModal from './CollectionCartPreviewModal';

vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

const product = {
  id: 'fixture', name: 'Fixture garment', currency: 'NGN', price: 82000, isAvailable: true,
  variants: [{ size: 'S', color: 'Black', stock: 1 }, { size: 'M', color: 'Blue', stock: 1 }],
};
const previewData = {
  collectionId: 'collection', collectionTitle: 'Fixture collection',
  totalProducts: 1, availableCount: 1, unavailableCount: 0,
  totalPrice: 82000, currency: 'NGN', products: [product],
};
const fixture = () => {
  const onAddToCart = vi.fn(async () => undefined);
  const onClose = vi.fn();
  render(<CollectionCartPreviewModal isOpen collection={{ id: 'collection', title: 'Fixture collection' }}
    previewData={previewData} onAddToCart={onAddToCart} onClose={onClose} />);
  return { onAddToCart, onClose };
};

afterEach(cleanup);

describe('CollectionCartPreviewModal variant controls', () => {
  it('opens the modal-level option surface, preserves required combinations and submits precisely the selected variant once', async () => {
    const { onAddToCart } = fixture();
    const dialog = screen.getByRole('dialog', { name: 'Bag All' });
    const variants = within(dialog).getByRole('group', { name: 'Variants for Fixture garment' });
    const add = within(dialog).getByRole('button', { name: 'Bag It' });
    expect(add).toBeDisabled();
    expect(within(dialog).getByText('1 item selected')).toBeVisible();
    const amounts = within(dialog).getAllByText(/82,000/);
    expect(amounts.at(-1)).toHaveClass('aru-price-current', 'font-bold');
    const size = within(variants).getByRole('button', { name: 'Size' });
    expect(within(dialog).getByRole('checkbox', { name: 'Bag Fixture garment' })).toBeChecked();
    fireEvent.click(size);
    const list = screen.getByRole('listbox', { name: 'Size' });
    expect(list.parentElement?.parentElement).toBe(document.body);
    expect(list.parentElement?.style.zIndex).toBe('calc(var(--z-modal) + 1)');
    fireEvent.click(within(list).getByRole('option', { name: 'M' }));
    expect(size).toHaveTextContent('M');
    expect(add).toBeDisabled();
    const color = within(variants).getByRole('button', { name: 'Color' });
    color.focus();
    fireEvent.keyDown(color, { key: 'ArrowDown' });
    const colorList = screen.getByRole('listbox', { name: 'Color' });
    expect(within(colorList).queryByRole('option', { name: 'Black' })).not.toBeInTheDocument();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(within(colorList).getByRole('option', { name: 'Blue' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(color).toHaveTextContent('Blue');
    expect(color).toHaveFocus();
    expect(add).toBeEnabled();
    fireEvent.click(add);
    await waitFor(() => expect(onAddToCart).toHaveBeenCalledExactlyOnceWith([
      { productId: 'fixture', quantity: 1, variantSize: 'M', variantColor: 'Blue' },
    ]));
  });

  it('closes only the active dropdown with Escape, allows clearing a required field, and never submits incomplete selection', () => {
    const { onClose, onAddToCart } = fixture();
    const dialog = screen.getByRole('dialog', { name: 'Bag All' });
    const size = within(dialog).getByRole('button', { name: 'Size' });
    size.focus();
    fireEvent.keyDown(size, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox', { name: 'Size' })).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(size).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(size);
    fireEvent.click(screen.getByRole('option', { name: 'S' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Color' }));
    fireEvent.click(screen.getByRole('option', { name: 'Black' }));
    const add = within(dialog).getByRole('button', { name: 'Bag It' });
    expect(add).toBeEnabled();
    fireEvent.click(size);
    fireEvent.click(screen.getByRole('option', { name: 'Select size' }));
    expect(add).toBeDisabled();
    fireEvent.click(add);
    expect(onAddToCart).not.toHaveBeenCalled();
  });
});
