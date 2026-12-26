import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userReducer from '@/features/userSlice';
import StorePaymentAccountPanel from '@/components/store/StorePaymentAccountPanel';
import BrandSettlementNoteFlag from '@/components/store/BrandSettlementNoteFlag';
import reviewStepSource from '@/components/store/wizard/StoreReviewStep.tsx?raw';

const api = vi.hoisted(() => ({
  getStorePaymentAccount: vi.fn(),
  listStorePaymentBanks: vi.fn(),
  updateStorePaymentAccount: vi.fn(),
  verifyStorePaymentAccount: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock('@/api/StoreApi', () => api);
vi.mock('@/api/httpClient', async importOriginal => ({...await importOriginal<typeof import('@/api/httpClient')>(),getApiSecurityIdentity:()=> 'owner:session:0:User',getApiSessionScope:()=>1}));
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

const transfersReady = { transferRecipientCode: 'RCP_fixture', transferRecipientActive: true };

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
  return screen.getByLabelText('Account number');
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
  it('does not claim live-bank limits merely because Test Bank is available', async () => {
    api.listStorePaymentBanks.mockResolvedValue([
      { id: 1, code: '058', name: 'Fixture Settlement Bank', currency: 'NGN' },
      { id: 2, code: '001', name: 'Test Bank', currency: 'NGN' },
    ]);
    api.verifyStorePaymentAccount.mockResolvedValue(lookup(FULL_NUMBER, 'FIXTURE HOLDER'));
    mount();
    const input = await ready();
    expect(screen.queryByText(/Test-mode limit is active/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sandbox option for development verification/)).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: FULL_NUMBER } });
    expect(await screen.findByText('Account name found · ownership not verified')).toBeInTheDocument();
    expect(screen.queryByText(/Test-mode limit is active/)).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Settlement bank'), { target: { value: '001' } });
    expect(screen.getByText(/sandbox option for development verification/)).toBeInTheDocument();
  });


  it('treats a legacy lookup as a found name, not a verified owner, and never auto-saves', async () => {
    api.verifyStorePaymentAccount.mockResolvedValue(lookup(FULL_NUMBER, 'ADA OBI'));
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });

    expect(await screen.findByText('Account name found · ownership not verified')).toBeInTheDocument();
    expect(screen.getByText('ADA OBI')).toBeInTheDocument();
    expect(screen.getByText('Account name found · ownership not verified')).toBeInTheDocument();
    expect(screen.queryByText(/^ownership verified$/i)).toBeNull();
    expect(screen.queryByText(new RegExp(FULL_NUMBER))).toBeNull();
    expect(screen.getByText(/\*{6}6789/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Owner Name')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('ADA OBI')).toBeNull();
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
    expect(screen.queryByText('Account name found · ownership not verified')).toBeNull();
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
    expect(screen.queryByText('Account name found · ownership not verified')).toBeNull();
  });

  it('marks the lookup expired when the server refuses the confirmation, keeps the inputs and looks it up again', async () => {
    api.verifyStorePaymentAccount
      .mockResolvedValueOnce(lookup(FULL_NUMBER, 'ADA OBI', { confirmationToken: 'stale-token' }))
      .mockResolvedValueOnce(lookup(FULL_NUMBER, 'ADA OBI', { confirmationToken: 'fresh-token' }));
    api.updateStorePaymentAccount
      .mockRejectedValueOnce({
        response: { status: 400, data: { code: 'PAYMENT_DESTINATION_CONFIRMATION_REQUIRED', message: 'Look up this account again and confirm it before saving.' } },
      })
      .mockResolvedValueOnce(accountResponse());
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });
    await screen.findByText('ADA OBI');
    fireEvent.click(screen.getByRole('checkbox', { name: /this is my business payout account/i }));
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));

    expect(await screen.findByText('Lookup expired')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /this is my business payout account/i })).toBeNull();
    expect(screen.getByDisplayValue(FULL_NUMBER)).toBeInTheDocument();
    expect(screen.getByLabelText('Settlement bank')).toHaveValue('058');

    fireEvent.click(screen.getByRole('button', { name: 'Look up again' }));
    await waitFor(() => expect(api.verifyStorePaymentAccount).toHaveBeenCalledTimes(2));
    expect(api.verifyStorePaymentAccount.mock.calls[1][0]).toEqual({ bankCode: '058', accountNumber: FULL_NUMBER });
    expect(await screen.findByText('Account name found · ownership not verified')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /this is my business payout account/i }));
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(2));
    expect(api.updateStorePaymentAccount.mock.calls[1][0]).toMatchObject({ confirmationToken: 'fresh-token' });
  });

  it('expires a lookup on its own once the confirmation window has passed and never sends it', async () => {
    api.verifyStorePaymentAccount.mockResolvedValue(
      lookup(FULL_NUMBER, 'ADA OBI', {
        confirmationToken: 'short-token',
        resolvedAt: '2026-12-11T10:00:00.000Z',
        confirmationExpiresAt: '2026-12-11T10:01:00.000Z',
      }),
    );
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });

    expect(await screen.findByText('Lookup expired')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
  });

  it('offers a retry for a failed lookup but not once the daily lookup limit is reached', async () => {
    api.verifyStorePaymentAccount
      .mockRejectedValueOnce({ response: { status: 503, data: { message: 'Lookup service unavailable' } } })
      .mockRejectedValueOnce({
        response: { status: 400, data: { message: 'Test mode daily limit of 3 live bank resolves exceeded. Use test bank codes 001 or upgrade to live mode.' } },
      });
    mount();
    fireEvent.change(await ready(), { target: { value: FULL_NUMBER } });

    fireEvent.click(await screen.findByRole('button', { name: 'Try the lookup again' }));
    expect(await screen.findByText(/daily limit/i)).toBeInTheDocument();
    expect(api.verifyStorePaymentAccount).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Try the lookup again' })).toBeNull();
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

  it('labels a synthetic lookup and confirmation as test-only despite a placeholder name', async () => {
    api.listStorePaymentBanks.mockResolvedValue([{ id: 1, code: '001', name: 'Test Bank', currency: 'NGN' }]);
    api.verifyStorePaymentAccount.mockResolvedValue(lookup(FULL_NUMBER, 'FIXTURE BRAND', {
      bankCode: '001', bankName: 'Test Bank',
      resolution: { status: 'SYNTHETIC', authoritative: false },
      confirmationToken: 'synthetic-test-token',
    }));
    mount();
    const bank = await screen.findByLabelText('Settlement bank');
    await screen.findByRole('option', { name: 'Test Bank' });
    fireEvent.change(bank, { target: { value: '001' } });
    fireEvent.change(screen.getByLabelText('Account number'), { target: { value: FULL_NUMBER } });
    expect(await screen.findByText('Sandbox result · ownership not verified')).toBeInTheDocument();
    expect(screen.getByText('FIXTURE BRAND')).toBeInTheDocument();
    expect(screen.queryByText('Account name found · ownership not verified')).not.toBeInTheDocument();
    expect(screen.queryByText('Name on the bank account')).not.toBeInTheDocument();
    expect(screen.getByText('For testing only.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    expect(toastMock.error).toHaveBeenCalledWith('Confirm this test payout destination before saving');
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: /confirm this test destination/i }));
    fireEvent.click(screen.getByRole('button', { name: /save and sync account/i }));
    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(1));
    expect(api.updateStorePaymentAccount.mock.calls[0][0]).toMatchObject({ bankCode: '001', confirmationToken: 'synthetic-test-token' });
  });

  it('distinguishes synthetic sync and setup readiness from actual payout eligibility', async () => {
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({
      status: 'ACTIVE', isReady: true, bankCode: '001', bankName: 'Test Bank', maskedAccountNumber: '******6789',
      accountName: 'FIXTURE CONTACT', resolution: { status: 'SYNTHETIC' }, ...transfersReady,
      ownership: { status: 'UNVERIFIED', reasonCode: 'SYNTHETIC_RESOLUTION_NOT_AUTHORITATIVE', nextAction: 'CONTACT_SUPPORT', updatedAt: null },
      payoutEligibility: { status: 'NOT_ENFORCED', reasonCode: null },
    }));
    mount();
    expect(await screen.findByText('Test account synced')).toBeInTheDocument();
    expect(screen.getByText('Ownership not verified (test account)')).toBeInTheDocument();
    expect(screen.getByText('Test account placeholder name: FIXTURE CONTACT')).toBeInTheDocument();
    expect(screen.queryByText(/Ready for payouts|Eligible for payouts|Ownership confirmed|Name on account:/i)).not.toBeInTheDocument();
    expect(reviewStepSource).toContain('Payout account ready for store setup');
    expect(reviewStepSource).toContain('paymentAccount?.isReady === true');
  });

  it('still identifies a saved Test Bank when synthetic ownership evaluation has not finished', async () => {
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({
      status: 'ACTIVE', isReady: true, bankCode: '001', bankName: 'Test Bank', maskedAccountNumber: '******6789',
      accountName: 'FIXTURE CONTACT', resolution: { status: 'RESOLVED' }, ...transfersReady,
      payoutEligibility: { status: 'NOT_ENFORCED', reasonCode: null },
    }));
    mount();
    expect(await screen.findByText('Test account synced')).toBeInTheDocument();
    expect(screen.getByText('Ownership not verified (test account)')).toBeInTheDocument();
    expect(screen.queryByText('Eligible for payouts')).not.toBeInTheDocument();
  });

  it('shows actual payout eligibility only for explicitly eligible, verified real destinations', async () => {
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({
      status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Fixture Bank', maskedAccountNumber: '******6789',
      resolution: { status: 'RESOLVED' }, ...transfersReady,
      ownership: { status: 'VERIFIED', reasonCode: null, nextAction: 'NONE', updatedAt: null },
      payoutEligibility: { status: 'ELIGIBLE', reasonCode: null },
    }));
    mount();
    expect(await screen.findByText('Eligible for payouts')).toBeInTheDocument();
    expect(screen.getByText('Ownership confirmed')).toBeInTheDocument();
  });

  it('uses one contextual primary action and keeps the recovery link discoverable', async () => {
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({
      status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Fixture Bank', maskedAccountNumber: '******6789',
      primaryContactName: 'Owner Name', primaryContactEmail: 'owner@example.test',
      resolution: { status: 'RESOLVED' },
      ownership: { status: 'VERIFIED', reasonCode: null, nextAction: 'NONE', updatedAt: null },
      payoutEligibility: { status: 'ELIGIBLE', reasonCode: null },
    }));
    mount();
    expect(await screen.findByRole('button', { name: 'Resync account' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Save changes and sync' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh status' })).not.toBeInTheDocument();
    const recovery = screen.getByRole('link', { name: /need help recovering verification access/i });
    expect(recovery).toHaveAttribute('href', '/settings/mfa-recovery');
    expect(recovery.className).toContain('--brand-primary');
    expect(recovery.className).toContain('underline');
    expect(recovery.className).toContain('focus-visible:ring-2');
    fireEvent.change(screen.getByDisplayValue('Owner Name'), { target: { value: 'Updated Contact' } });
    expect(screen.queryByRole('button', { name: 'Resync account' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes and sync' }));
    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(1));
    expect(api.updateStorePaymentAccount.mock.calls[0][0]).toMatchObject({ bankCode: '058', primaryContactName: 'Updated Contact', accountNumber: undefined });
  });

  it('refreshes pending sync without making a payout mutation and offers one retry for explicit sync error', async () => {
    const base = { isReady: false, bankCode: '058', bankName: 'Fixture Bank', maskedAccountNumber: '******6789' };
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({ ...base, status: 'PENDING_SYNC' }));
    mount();
    const refresh = await screen.findByRole('button', { name: 'Refresh status' });
    expect(screen.queryByRole('button', { name: 'Resync account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes and sync' })).not.toBeInTheDocument();
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({ ...base, status: 'SYNC_ERROR' }));
    fireEvent.click(refresh);
    const retry = await screen.findByRole('button', { name: 'Retry sync' });
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
    fireEvent.click(retry);
    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(1));
    expect(api.updateStorePaymentAccount.mock.calls[0][0]).toMatchObject({ bankCode: '058', accountNumber: undefined });
  });

  it('keeps lookup confirmation and the payout-change dialogue when a saved bank changes', async () => {
    api.getStorePaymentAccount.mockResolvedValue(accountResponse({
      status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Fixture Bank', maskedAccountNumber: '******6789',
    }));
    api.listStorePaymentBanks.mockResolvedValue([
      { id: 1, code: '058', name: 'Fixture Bank', currency: 'NGN' },
      { id: 2, code: '057', name: 'Another Fixture Bank', currency: 'NGN' },
    ]);
    api.verifyStorePaymentAccount.mockResolvedValue(lookup(OTHER_NUMBER, 'FIXTURE HOLDER', {
      bankCode: '057', bankName: 'Another Fixture Bank', confirmationToken: 'change-fixture-token',
    }));
    mount();
    await screen.findByRole('button', { name: 'Resync account' });
    fireEvent.change(screen.getByLabelText('Settlement bank'), { target: { value: '057' } });
    fireEvent.change(screen.getByLabelText('Account number'), { target: { value: OTHER_NUMBER } });
    await screen.findByText('FIXTURE HOLDER');
    fireEvent.click(screen.getByRole('checkbox', { name: /this is my business payout account/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes and sync' }));
    expect(await screen.findByText('Confirm payout account change')).toBeInTheDocument();
    expect(api.updateStorePaymentAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save and sync' }));
    await waitFor(() => expect(api.updateStorePaymentAccount).toHaveBeenCalledTimes(1));
    expect(api.updateStorePaymentAccount.mock.calls[0][0]).toMatchObject({ bankCode: '057', accountNumber: OTHER_NUMBER, confirmationToken: 'change-fixture-token' });
  });

  it('says plainly when a saved account cannot receive transfers yet', async () => {
    api.getStorePaymentAccount.mockResolvedValue(
      accountResponse({ status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Guaranty Trust Bank', maskedAccountNumber: '******6789' }),
    );
    mount();

    expect(await screen.findByText('Not set up for transfers yet')).toBeInTheDocument();
    expect(screen.queryByText('Payout account synced')).not.toBeInTheDocument();
  });

  it('makes no ownership claim when the server sends no ownership state', async () => {
    api.getStorePaymentAccount.mockResolvedValue(
      accountResponse({ status: 'ACTIVE', isReady: true, bankCode: '058', bankName: 'Guaranty Trust Bank', maskedAccountNumber: '******6789' , ...transfersReady }),
    );
    mount();

    expect(await screen.findByText('Payout account synced')).toBeInTheDocument();
    expect(screen.queryByText('Eligible for payouts')).not.toBeInTheDocument();
    expect(screen.queryByText(/ownership/i)).toBeNull();
  });
});

describe('Store Review settlement disclosure', () => {
  it('keeps material terms visible, expands full details, and preserves mandatory acknowledgement', () => {
    render(<BrandSettlementNoteFlag />);
    expect(screen.getByText(/Gross payments less commission/)).toBeVisible();
    expect(screen.getByText(/payouts pause until recovered/)).toBeVisible();
    const summary = screen.getByText('Read full settlement and refund details');
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(screen.getByText('Seller Terms §8.2')).toHaveAttribute('href', '/seller-terms');
    expect(reviewStepSource).toContain('checked={data.termsAccepted}');
    expect(reviewStepSource).toContain('disabled={!allRequirementsMet || !data.termsAccepted || isSaving}');
    expect(reviewStepSource).toContain('/seller-terms#store-guidelines');
  });
});
