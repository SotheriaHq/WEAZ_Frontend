import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ requestPayout: vi.fn() }));
const store = vi.hoisted(() => ({ getStoreWallet: vi.fn() }));

vi.mock('@/api/BrandApi', () => ({ brandApi: api }));
vi.mock('@/api/StoreApi', () => store);
vi.mock('@/components/payouts/PayoutConfirmDialog', () => ({
  default: ({ open, onConfirmed }: { open: boolean; onConfirmed: () => void }) =>
    open ? (
      <div role="dialog">
        Enter emailed code
        <button type="button" onClick={onConfirmed}>
          Confirm code
        </button>
      </div>
    ) : null,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import PayoutRequestFlow from './PayoutRequestFlow';

const wallet = (account: Record<string, unknown> | null, available = 490540) => ({
  brandId: 'brand-1',
  currency: 'NGN',
  paymentAccount: account,
  summary: { availableForPayout: available },
  recentPayouts: [],
});

const ready = {
  status: 'ACTIVE',
  transferRecipientCode: 'RCP_1',
  transferRecipientActive: true,
  bankName: 'Test Bank',
  maskedAccountNumber: '******6789',
};

const renderFlow = (onSubmitted = vi.fn()) =>
  render(
    <MemoryRouter>
      <PayoutRequestFlow open brandId="brand-1" onClose={vi.fn()} onSubmitted={onSubmitted} />
    </MemoryRouter>,
  );

beforeEach(() => {
  api.requestPayout.mockReset();
  store.getStoreWallet.mockReset();
});

it('says plainly when the bank account cannot receive transfers yet', async () => {
  store.getStoreWallet.mockResolvedValue(
    wallet({ ...ready, transferRecipientCode: null, transferRecipientActive: false }),
  );
  renderFlow();
  expect(await screen.findByText('Bank account not set up for transfers yet')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open payout settings' })).toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: 'Payout amount' })).toBeNull();
  expect(api.requestPayout).not.toHaveBeenCalled();
});

it('rejects amounts under the minimum or over the balance', async () => {
  store.getStoreWallet.mockResolvedValue(wallet(ready, 20000));
  renderFlow();
  const input = await screen.findByRole('textbox', { name: 'Payout amount' });
  fireEvent.change(input, { target: { value: '4000' } });
  expect(screen.getByRole('alert')).toHaveTextContent('The minimum payout is');
  expect(screen.getByRole('button', { name: 'Review payout' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '25000' } });
  expect(screen.getByRole('alert')).toHaveTextContent('You can pay out up to');
  expect(screen.getByRole('button', { name: 'Review payout' })).toBeDisabled();
});

it('fills Max with the whole balance and walks through to the submitted state', async () => {
  store.getStoreWallet.mockResolvedValue(wallet(ready, 20000));
  api.requestPayout.mockResolvedValue({ emailHint: 'b***@x.com', amount: 20000 });
  const onSubmitted = vi.fn();
  renderFlow(onSubmitted);
  fireEvent.click(await screen.findByRole('button', { name: 'Max' }));
  expect(screen.getByRole('textbox', { name: 'Payout amount' })).toHaveValue('20000');
  fireEvent.click(screen.getByRole('button', { name: 'Review payout' }));
  expect(screen.getByText('You receive')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(() => expect(api.requestPayout).toHaveBeenCalledWith('brand-1', 20000));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm code' }));
  expect(await screen.findByText('Payout requested')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View payout history' })).toHaveAttribute('href', '/store/payouts');
  expect(onSubmitted).toHaveBeenCalledTimes(1);
});
