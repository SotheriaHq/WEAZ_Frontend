import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userReducer from '@/features/userSlice';
import StorePaymentAccountPanel from '@/components/store/StorePaymentAccountPanel';

const api = vi.hoisted(() => ({
  getStorePaymentAccount: vi.fn(),
  listStorePaymentBanks: vi.fn(),
  updateStorePaymentAccount: vi.fn(),
  verifyStorePaymentAccount: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock('@/api/StoreApi', () => api);
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/components/media/MediaRenderer', () => ({ default: () => null }));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }> }) => (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  ),
}));

const FULL_NUMBER = '0123456789';
const OTHER_NUMBER = '9876543210';

function accountResponse(account: Record<string, unknown> = {}) {
  return {
    brandId: 'brand',
    provider: 'PAYSTACK',
    isRequiredForStoreOpen: true,
    suggestedDefaults: {
      businessName: 'Fixture Brand',
      primaryContactName: 'Owner Name',
      primaryContactEmail: 'owner@example.test',
      primaryContactPhone: null,
    },
    account: { status: 'PENDING_SETUP', isReady: false, bankCode: null, bankName: null, maskedAccountNumber: null, ...account },
  };
}

function lookup(number: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    bankCode: '058',
    bankName: 'Guaranty Trust Bank',
    paystackBankId: 1,
    accountNumber: number,
    maskedAccountNumber: `******${number.slice(-4)}`,
    accountName: name,
    message: 'Bank account verified successfully',
    verifiedAt: '2026-12-06T10:00:00.000Z',
    ...extra,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function mount() {
  const store = configureStore({
    reducer: { user: userReducer },
    preloadedState: {
      user: { isAuthenticated: true, profile: { id: 'owner', role: 'User', type: 'BRAND', activeBrandId: 'brand' } as never } as never,
    },
  });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <StorePaymentAccountPanel mode="wizard" />
      </MemoryRouter>
    </Provider>,
  );
}

async function ready() {
  const select = await screen.findByLabelText('Settlement bank');
  await waitFor(() => expect(screen.queryByText('Loading payout details...')).toBeNull());
  fireEvent.change(select, { target: { value: '058' } });
  return screen.getByPlaceholderText('0001234567');
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  api.getStorePaymentAccount.mockResolvedValue(accountResponse());
  api.listStorePaymentBanks.mockResolvedValue([{ id: 1, code: '058', name: 'Guaranty Trust Bank', currency: 'NGN' }]);
  api.updateStorePaymentAccount.mockResolvedValue(accountResponse());
});
afterEach(() => cleanup());

describe('Studio payout destination lookup', () => {
  it('treats a legacy lookup as a found name, not a verified owner, and never auto-saves', async () => {
    api.verifyStorePaymentAccount.mockResolvedValue(lookup(FULL_NUMBER, 'ADA OBI'));
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });

    expect(await screen.findByText('Account name found')).toBeInTheDocument();
    expect(screen.getByText('ADA OBI')).toBeInTheDocument();
    expect(screen.queryByText(/verified/i)).toBeNull();
    // The full number stays in the input only; nothing renders it as text.
    expect(screen.queryByText(new RegExp(FULL_NUMBER))).toBeNull();
    expect(screen.getByText(/\*{6}6789/)).toBeInTheDocument();
    // Contact name is not replaced by the holder name.
    expect(screen.getByDisplayValue('Owner Name')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('ADA OBI')).toBeNull();
    // No automatic first-time sync in the wizard.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
  });

  it('ignores a late answer for an account the brand has since replaced', async () => {
    const first = deferred<ReturnType<typeof lookup>>();
    api.verifyStorePaymentAccount
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(async () => lookup(OTHER_NUMBER, 'SECOND HOLDER'));
    mount();
    const input = await ready();
    fireEvent.change(input, { target: { value: FULL_NUMBER } });
    await waitFor(() => expect(api.verifyStorePaymentAccount).toHaveBeenCalledTimes(1));
    const firstSignal = api.verifyStorePaymentAccount.mock.calls[0][1]?.signal as AbortSignal;

    fireEvent.change(input, { target: { value: OTHER_NUMBER } });
    expect(firstSignal.aborted).toBe(true);
    expect(await screen.findByText('SECOND HOLDER')).toBeInTheDocument();

    await act(async () => { first.resolve(lookup(FULL_NUMBER, 'FIRST HOLDER')); });
    expect(screen.queryByText('FIRST HOLDER')).toBeNull();
    expect(screen.getByText('SECOND HOLDER')).toBeInTheDocument();
  });

  it('ignores a late answer after the number drops below ten digits', async () => {
    const first = deferred<ReturnType<typeof lookup>>();
    api.verifyStorePaymentAccount.mockImplementationOnce(() => first.promise);
    mount();
    const input = await ready();
    fireEvent.change(input, { target: { value: FULL_NUMBER } });
    await waitFor(() => expect(api.verifyStorePaymentAccount).toHaveBeenCalledTimes(1));

    fireEvent.change(input, { target: { value: FULL_NUMBER.slice(0, 9) } });
    await act(async () => { first.resolve(lookup(FULL_NUMBER, 'LATE HOLDER')); });

    expect(screen.queryByText('LATE HOLDER')).toBeNull();
    expect(screen.queryByText('Account name found')).toBeNull();
    expect(screen.getByDisplayValue(FULL_NUMBER.slice(0, 9))).toBeInTheDocument();
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
  });

  it('requires an explicit confirmation and sends the lookup token with the new destination', async () => {
    api.verifyStorePaymentAccount.mockResolvedValue(
      lookup(FULL_NUMBER, 'ADA OBI', {
        resolution: { status: 'RESOLVED', authoritative: true },
        ownership: { status: 'UNVERIFIED', reasonCode: 'LOOKUP_IS_NOT_OWNERSHIP' },
        confirmationToken: 'token-1',
      }),
    );
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });
    await screen.findByText('ADA OBI');

    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    expect(toastMock.error).toHaveBeenCalledWith('Confirm this is your business payout account before saving');
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: /this is my business payout account/i }));
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));

    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(1));
    expect(api.updateStorePaymentAccount.mock.calls[0][0]).toMatchObject({
      bankCode: '058',
      accountNumber: FULL_NUMBER,
      primaryContactName: 'Owner Name',
      confirmationToken: 'token-1',
    });
  });

  it('drops the confirmation when the number changes after confirming', async () => {
    api.verifyStorePaymentAccount
      .mockResolvedValueOnce(lookup(FULL_NUMBER, 'ADA OBI', { confirmationToken: 'token-1' }))
      .mockResolvedValueOnce(lookup(OTHER_NUMBER, 'BOLA ADE', { confirmationToken: 'token-2' }));
    mount();
    const input = await ready();
    fireEvent.change(input, { target: { value: FULL_NUMBER } });
    await screen.findByText('ADA OBI');
    fireEvent.click(screen.getByRole('checkbox', { name: /this is my business payout account/i }));

    fireEvent.change(input, { target: { value: OTHER_NUMBER } });
    await screen.findByText('BOLA ADE');
    expect(screen.getByRole('checkbox', { name: /this is my business payout account/i })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
  });

  it('shows the provider message for an unresolved account and offers no confirmation', async () => {
    api.verifyStorePaymentAccount.mockRejectedValue({
      response: { status: 422, data: { message: "We couldn't confirm the account name for this account. Check the number and bank, then try again." } },
    });
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });

    expect(await screen.findByText(/couldn't confirm the account name/i)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /this is my business payout account/i })).toBeNull();
    expect(screen.queryByText('Account name found')).toBeNull();
  });

  it('shows server ownership and paused payouts without claiming readiness', async () => {
    api.getStorePaymentAccount.mockResolvedValue(
      accountResponse({
        status: 'ACTIVE',
        isReady: true,
        bankCode: '058',
        bankName: 'Guaranty Trust Bank',
        maskedAccountNumber: '******6789',
        ownership: { status: 'REVIEW_REQUIRED', reasonCode: 'NAME_AMBIGUOUS', nextAction: 'AWAIT_REVIEW', updatedAt: null },
        payoutEligibility: { status: 'BLOCKED', reasonCode: 'OWNERSHIP_NOT_VERIFIED' },
      }),
    );
    mount();

    expect(await screen.findByText('Ownership under review')).toBeInTheDocument();
    expect(screen.getByText('Payouts paused')).toBeInTheDocument();
    expect(screen.getByText("We're reviewing this account. Payouts start once it's confirmed.")).toBeInTheDocument();
    expect(screen.queryByText('Ready for payouts')).toBeNull();
  });

  it('makes no ownership claim when the server sends no ownership state', async () => {
    api.getStorePaymentAccount.mockResolvedValue(
      accountResponse({ status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Guaranty Trust Bank', maskedAccountNumber: '******6789' }),
    );
    mount();

    expect(await screen.findByText('Ready for payouts')).toBeInTheDocument();
    expect(screen.queryByText(/ownership/i)).toBeNull();
  });
});
