import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { hasOrderReceipt, OrderDetailRows, OrderReceiptView } from './OrderReceiptView';

it('requires a recorded paid or refunded payment before offering a receipt', () => {
  expect(hasOrderReceipt('PENDING', 'bank-ref')).toBe(false);
  expect(hasOrderReceipt('REVIEW', 'bank-ref')).toBe(false);
  expect(hasOrderReceipt('PAID', ' ')).toBe(false);
  expect(hasOrderReceipt('PAID', undefined, 'bank-ref')).toBe(true);
  expect(hasOrderReceipt('REFUNDED', 'bank-ref')).toBe(true);
});

it('mounts proof only inside the receipt dialog and returns focus on close', () => {
  render(<OrderReceiptView orderCode="CO-FIXTURE">
    <OrderDetailRows rows={[
      { label: 'Confirmed charge', value: '₦107,500.00', monetary: true },
      { label: 'Reference', value: 'X'.repeat(120) },
    ]} />
  </OrderReceiptView>);
  const trigger = screen.getByRole('button', { name: 'View receipt' });
  const dialog = document.querySelector('dialog')!;
  Object.defineProperties(dialog, {
    showModal: { value: () => dialog.setAttribute('open', '') },
    close: { value: () => { dialog.removeAttribute('open'); fireEvent(dialog, new Event('close')); } },
  });
  expect(screen.queryByText('₦107,500.00')).not.toBeInTheDocument();
  fireEvent.click(trigger);
  const receipt = within(screen.getByRole('dialog', { name: 'Receipt' }));
  expect(receipt.getByText('CO-FIXTURE')).toBeVisible();
  expect(receipt.getByText('₦107,500.00')).toHaveClass('font-bold', 'text-primary');
  expect(receipt.getByText('X'.repeat(120))).toHaveClass('min-w-0');
  fireEvent.click(receipt.getByRole('button', { name: 'Close' }));
  expect(trigger).toHaveFocus();
  expect(screen.queryByText('₦107,500.00')).not.toBeInTheDocument();
});
