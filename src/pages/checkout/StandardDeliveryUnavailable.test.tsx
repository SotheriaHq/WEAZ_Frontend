import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/api/PaymentApi', () => ({ paymentApi: {} }));
import { StandardDeliveryCheckoutPanel } from './StandardDeliveryCheckout';

type Props = React.ComponentProps<typeof StandardDeliveryCheckoutPanel>;
const show = (reason: string) => render(
  <StandardDeliveryCheckoutPanel
    controls={{ active: true, options: { context: 'a', error: false, value: { status: 'UNAVAILABLE', reason } }, validOptions: null,
      selected: {}, destinationId: null, deliveryError: null, stop: vi.fn() } as unknown as Props['controls']}
    quote={null} names={{}} addressId="home" pending={false} submitting={false} retryQuote={vi.fn()} />,
);

afterEach(cleanup);

it.each([
  ['UNSUPPORTED_CHECKOUT', /aren’t available for this order/],
  ['MISSING_SELLER_RULE', /hasn’t set delivery dates for your area/],
])('says why there is no delivery date (%s) and that payment can go on', (reason, words) => {
  show(reason);
  const message = screen.getByRole('status');
  expect(message).toHaveTextContent(words);
  expect(message).toHaveTextContent('You can still continue to payment.');
  expect(screen.getByRole('button', { name: 'Continue without confirmed delivery dates' })).toBeEnabled();
});

it('explains incompatible seller terms for the test and does not offer payment without confirmed dates', () => {
  show('UNSUPPORTED_SELLER_TERMS');
  expect(screen.getByRole('status')).toHaveTextContent('This seller’s current cancellation or return policy does not support this delivery-date test.');
  expect(screen.queryByRole('button', { name: 'Continue without confirmed delivery dates' })).not.toBeInTheDocument();
});
