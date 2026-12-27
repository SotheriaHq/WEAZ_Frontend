import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DisputeProposalPanel from './DisputeProposalPanel';

afterEach(cleanup);
const proposal = {
  resolution: 'MEDIATED_EXTENSION', note: 'Synthetic proposal', extraDays: 1,
  refundAmount: null, respondByAt: new Date(Date.now() + 60 * 3600000).toISOString(),
};
function setup(onRespond: (accept: boolean) => Promise<boolean>, patch = {}) {
  render(<DisputeProposalPanel dispute={{ id: 'synthetic-dispute', proposal: { ...proposal, ...patch } }} onRespond={onRespond} />);
  return { yes: screen.getByRole('button', { name: /Yes, that works/i }), no: screen.getByRole('button', { name: /No — keep looking at it/i }) };
}

describe('dispute decision confirmation', () => {
  it('does not claim success while the request is pending, and prevents a second answer', async () => {
    let resolve!: (value: boolean) => void;
    const onRespond = vi.fn(() => new Promise<boolean>(r => { resolve = r; }));
    const { yes, no } = setup(onRespond);
    fireEvent.click(yes);
    expect(yes).toBeDisabled();
    expect(no).toBeDisabled();
    expect(screen.queryByText(/Thanks — we have told/i)).not.toBeInTheDocument();
    fireEvent.click(no);
    expect(onRespond).toHaveBeenCalledTimes(1);
    resolve(true);
    expect(await screen.findByText(/Thanks — we have told/i)).toBeVisible();
  });
  it('keeps both choices available after a failed response, then confirms a successful retry', async () => {
    const onRespond = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { yes, no } = setup(onRespond);
    fireEvent.click(no);
    await waitFor(() => expect(yes).toBeEnabled());
    expect(no).toBeEnabled();
    expect(screen.queryByText(/Thanks\. ARU is picking/i)).not.toBeInTheDocument();
    fireEvent.click(no);
    expect(await screen.findByText(/Thanks\. ARU is picking/i)).toBeVisible();
    expect(onRespond).toHaveBeenNthCalledWith(1, false);
    expect(onRespond).toHaveBeenNthCalledWith(2, false);
  });
  it('keeps a rejected network request retryable without confirming an answer', async () => {
    const onRespond = vi.fn().mockRejectedValue(new Error('Network unavailable'));
    const { yes, no } = setup(onRespond);
    fireEvent.click(yes);
    await waitFor(() => expect(yes).toBeEnabled());
    expect(no).toBeEnabled();
    expect(screen.queryByText(/Thanks — we have told/i)).not.toBeInTheDocument();
  });
  it('shows expired proposal without submitting any answer', () => {
    const onRespond = vi.fn().mockResolvedValue(true);
    const { yes, no } = setup(onRespond, { respondByAt: new Date(0).toISOString() });
    expect(yes).toBeDisabled();
    expect(no).toBeDisabled();
    expect(screen.getByText(/This has expired/i)).toBeVisible();
    fireEvent.click(yes);
    expect(onRespond).not.toHaveBeenCalled();
  });
});
