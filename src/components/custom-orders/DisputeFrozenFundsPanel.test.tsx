import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DisputeFrozenFundsPanel from './DisputeFrozenFundsPanel';
import type { CustomOrderDisputeFunds } from '@/api/CustomOrderApi';
import { ADMIN_PERMISSION_CODE_BY_KEY } from '@/constants/adminPermissions';

const api = vi.hoisted(() => ({ releaseDisputeFrozenFunds: vi.fn() }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersAdminApi: api }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const frozen: CustomOrderDisputeFunds = {
  currency: 'NGN',
  frozenForDispute: 55440,
  hasActiveDispute: true,
  activeRelease: null,
  releases: [],
};

const REASON = 'Evidence reviewed; brand delivered as agreed.';

describe('DisputeFrozenFundsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.releaseDisputeFrozenFunds.mockResolvedValue({ created: true });
  });
  afterEach(cleanup);

  it('maps the permission key the page checks to the backend code', () => {
    expect(ADMIN_PERMISSION_CODE_BY_KEY.FINANCE_DISPUTE_FUNDS_RELEASE).toBe(
      'finance.dispute_funds.release',
    );
  });

  it('shows the frozen amount and the release action to an admin with the permission', () => {
    render(
      <DisputeFrozenFundsPanel orderId="order-1" disputeFunds={frozen} canRelease onReleased={vi.fn()} />,
    );
    expect(screen.getByText(/Frozen while dispute is open:/)).toHaveTextContent(/55,440/);
    expect(screen.getByRole('button', { name: 'Release frozen funds' })).toBeInTheDocument();
    expect(screen.getByLabelText('Reason for releasing the frozen funds')).toBeInTheDocument();
  });

  it('shows the frozen amount but hides the action without the permission', () => {
    render(
      <DisputeFrozenFundsPanel
        orderId="order-1"
        disputeFunds={frozen}
        canRelease={false}
        onReleased={vi.fn()}
      />,
    );
    expect(screen.getByText(/Frozen while dispute is open:/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release frozen funds' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Reason for releasing the frozen funds')).not.toBeInTheDocument();
  });

  it('renders nothing when nothing is frozen or released', () => {
    const { container } = render(
      <DisputeFrozenFundsPanel
        orderId="order-1"
        disputeFunds={{ ...frozen, frozenForDispute: 0 }}
        canRelease
        onReleased={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('needs a reason and a confirmation before it releases', async () => {
    const onReleased = vi.fn();
    render(
      <DisputeFrozenFundsPanel orderId="order-1" disputeFunds={frozen} canRelease onReleased={onReleased} />,
    );
    const button = screen.getByRole('button', { name: 'Release frozen funds' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reason for releasing the frozen funds'), {
      target: { value: `  ${REASON}  ` },
    });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(api.releaseDisputeFrozenFunds).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Release funds' }));
    await waitFor(() =>
      expect(api.releaseDisputeFrozenFunds).toHaveBeenCalledWith('order-1', { reason: REASON }),
    );
    await waitFor(() => expect(onReleased).toHaveBeenCalled());
  });


  it('retains the exact reason and shows the authoritative record after the mocked reload', async () => {
    let complete!: (value: { created: boolean }) => void;
    api.releaseDisputeFrozenFunds.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    const onReleased = vi.fn();
    const view = render(
      <DisputeFrozenFundsPanel orderId="order-1" disputeFunds={frozen} canRelease onReleased={onReleased} />,
    );
    const recorded: CustomOrderDisputeFunds = {
      ...frozen,
      frozenForDispute: 0,
      activeRelease: {
        id: 'release-1', disputeId: 'dispute-1', reason: REASON, amount: 55440, currency: 'NGN',
        releasedAt: '2026-12-26T12:00:00.000Z',
        releasedBy: { id: 'admin-1', username: 'ops-lead', email: null }, active: true,
      },
    };
    onReleased.mockImplementation(() => {
      view.rerender(<DisputeFrozenFundsPanel orderId="order-1" disputeFunds={recorded} canRelease onReleased={onReleased} />);
    });
    const action = screen.getByRole('button', { name: 'Release frozen funds' });
    const field = screen.getByLabelText('Reason for releasing the frozen funds');
    fireEvent.change(field, { target: { value: '  short  ' } });
    expect(action).toBeDisabled();
    fireEvent.change(field, { target: { value: `  ${REASON}  ` } });
    fireEvent.click(action);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.releaseDisputeFrozenFunds).not.toHaveBeenCalled();
    expect(onReleased).not.toHaveBeenCalled();

    fireEvent.click(action);
    fireEvent.click(await screen.findByRole('button', { name: 'Release funds' }));
    expect(await screen.findByRole('button', { name: 'Processing...' })).toBeDisabled();
    expect(api.releaseDisputeFrozenFunds).toHaveBeenCalledTimes(1);
    expect(api.releaseDisputeFrozenFunds).toHaveBeenCalledWith('order-1', { reason: REASON });
    expect(onReleased).not.toHaveBeenCalled();
    complete({ created: true });
    await waitFor(() => expect(onReleased).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(`Reason: ${REASON}`)).toBeVisible();
    expect(screen.getByText(/Released .*55,440.* to the brand balance/)).toBeVisible();
    expect(screen.getByText(/By ops-lead on/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Release frozen funds' })).not.toBeInTheDocument();
    expect(api.releaseDisputeFrozenFunds).toHaveBeenCalledTimes(1);
  });

  it('shows who released the money, when and why', () => {
    render(
      <DisputeFrozenFundsPanel
        orderId="order-1"
        disputeFunds={{
          ...frozen,
          frozenForDispute: 0,
          activeRelease: {
            id: 'release-1',
            disputeId: 'dispute-1',
            reason: REASON,
            amount: 55440,
            currency: 'NGN',
            releasedAt: '2026-12-26T12:00:00.000Z',
            releasedBy: { id: 'admin-1', username: 'ops-lead', email: null },
            active: true,
          },
        }}
        canRelease
        onReleased={vi.fn()}
      />,
    );
    expect(screen.getByText(/Released .*55,440.* to the brand balance/)).toBeInTheDocument();
    expect(screen.getByText(/By ops-lead on/)).toBeInTheDocument();
    expect(screen.getByText(`Reason: ${REASON}`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release frozen funds' })).not.toBeInTheDocument();
  });
});
