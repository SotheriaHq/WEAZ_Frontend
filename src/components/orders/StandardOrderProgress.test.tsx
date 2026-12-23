import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { StandardOrderProgress } from './StandardOrderProgress';

afterEach(cleanup);

it('does not mark pending payment confirmed', () => {
  render(<StandardOrderProgress order={{ status: 'PROCESSING', paymentStatus: 'PENDING' }} />);
  expect(screen.getByText('Payment pending').closest('li')).toHaveAttribute('aria-current', 'step');
  expect(screen.queryByText('Payment confirmed')).not.toBeInTheDocument();
});

it('keeps delivered separate from buyer receipt confirmation', () => {
  const { rerender } = render(<StandardOrderProgress order={{ status: 'DELIVERED', paymentStatus: 'PAID' }} />);
  expect(screen.getByText('Receipt confirmed').closest('li')).toHaveAttribute('aria-current', 'step');
  rerender(<StandardOrderProgress order={{ status: 'DELIVERED', paymentStatus: 'PAID', buyerConfirmedDeliveryAt: '2026-12-01T00:00:00Z' }} />);
  expect(screen.getByText('Receipt confirmed').closest('li')).not.toHaveAttribute('aria-current');
  expect(screen.getByText('Receipt confirmed').closest('li')).toHaveTextContent('Completed:');
});
