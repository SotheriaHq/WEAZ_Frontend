import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProviderFeeEvidencePreview from './ProviderFeeEvidencePreview';
import source from './AdminFinancePage.tsx?raw';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get, post }, getApiSessionScope: () => 1, getApiSecurityIdentity: () => 'finance-fixture' }));
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); });
const ref = 'TH-UC-test-1';
const evidence = { reference:ref, existingStatus:'PROCESSING', currency:'NGN', expectedMinor:9750000, provider:{ status:'success', transactionId:'123', channel:'card', amountMinor:9908630, requestedMinor:9750000, feesMinor:158630 }, evidenceOutcome:'DISCREPANCY', evidenceReasons:['OVERPAID'], amountAndFeeArithmeticMatches:true, checkoutStatus:'PAYMENT_PROCESSING', checkoutExpiresAt:'2030-01-01T00:00:00.000Z', actionPerformed:false };

describe('read-only Admin provider fee evidence', () => {
  it('requests evidence only after explicit click, displays verified fields without mutation actions', async () => {
    get.mockResolvedValue({data:evidence});
    render(<ProviderFeeEvidencePreview reference={ref} />);
    expect(get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name:'Read provider fee evidence'}));
    expect(await screen.findByText('Matches the original amount')).toBeInTheDocument();
    expect(screen.getByText('₦99,086.30')).toBeInTheDocument();
    expect(screen.getByText('₦1,586.30')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/admin/finance/payments/'+ref+'/provider-fee-evidence',expect.objectContaining({signal:expect.any(AbortSignal)}));
    expect(screen.getByText(/Do not pay again/)).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
  it('never presents missing fees as zero and never accepts wrong-reference responses', async () => {
    get.mockResolvedValueOnce({data:{...evidence,provider:{...evidence.provider,requestedMinor:null,feesMinor:null},amountAndFeeArithmeticMatches:false}})
      .mockResolvedValueOnce({data:{...evidence,reference:'foreign'}});
    render(<ProviderFeeEvidencePreview reference={ref} />);
    fireEvent.click(screen.getByRole('button',{name:'Read provider fee evidence'}));
    expect(await screen.findByText('Unverified or does not match')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button',{name:'Read provider fee evidence'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('No payment action was performed');
    expect(screen.queryByText('₦99,086.30')).not.toBeInTheDocument();
  });
  it('explains a released commitment without adding a payment action', async () => {
    get.mockResolvedValue({ data: {
      ...evidence, providerFeeProven: true,
      recoveryAssessment: {
        disposition: 'REFUND_OR_NEW_COMMITMENT_REVIEW',
        reasons: ['ORIGINAL_HOLD_RELEASED', 'EXACT_ORIGINAL_RESERVATION_MISSING'],
        actionPerformed: false,
      },
    } });
    render(<ProviderFeeEvidencePreview reference={ref} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read provider fee evidence' }));
    expect(await screen.findByRole('heading', { name: 'Review a refund or a new commitment with the shopper' })).toBeVisible();
    expect(screen.getByText('Verified for this capture')).toBeVisible();
    expect(screen.getByText('The original inventory hold was released.')).toBeVisible();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
  it('files only an explicit internal review bound to the exact reviewed capture', async () => {
    get.mockResolvedValue({ data: { ...evidence, providerFeeProven: true, canRequestReleasedFeeReview: true } });
    post.mockResolvedValue({ data: { reference: ref, reviewId: 'fixture-review', paymentActionPerformed: false } });
    render(<ProviderFeeEvidencePreview reference={ref} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read provider fee evidence' }));
    const file = await screen.findByRole('button', { name: 'File Finance review only' });
    expect(file).toBeDisabled();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason for Finance review'), { target: { value: 'Expired commitment and released inventory' } });
    fireEvent.click(file);
    expect(await screen.findByRole('status')).toHaveTextContent('No funds moved and no order was created.');
    expect(post).toHaveBeenCalledWith('/admin/finance/payments/'+ref+'/released-buyer-fee-review', {
      expectedReference: ref, expectedTransactionId: '123', expectedGrossMinor: 9908630,
      expectedFeeMinor: 158630, reason: 'Expired commitment and released inventory',
    }, expect.objectContaining({ _authScope: 1, _securityIdentity: 'finance-fixture' }));
  });
  it('keeps the detail mount restricted by both permission and server authority',()=>{
    expect(source).toMatch(/canProcess && paymentDetail\.providerFeeEvidencePreviewAvailable === true/);
    expect(source).toContain('key={paymentDetail.reference}');
  });
});
