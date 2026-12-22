import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProviderFeeEvidencePreview from './ProviderFeeEvidencePreview';
import source from './AdminFinancePage.tsx?raw';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get } }));
afterEach(() => { cleanup(); get.mockReset(); });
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
  it('keeps the detail mount restricted by both permission and server authority',()=>{
    expect(source).toMatch(/canProcess && paymentDetail\.providerFeeEvidencePreviewAvailable === true/);
    expect(source).toContain('key={paymentDetail.reference}');
  });
});
