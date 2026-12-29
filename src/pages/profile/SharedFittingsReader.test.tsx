import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SharedFittingsReader from './SharedFittingsReader';

const requests = vi.hoisted(() => ({ getShares: vi.fn(), getPublicProfile: vi.fn() }));
vi.mock('@/api/SizeFitApi', () => ({ SizeFitApi: requests }));

const approved = {
  sharesReceived: [{ ownerId: 'shopper-1', viewerId: 'brand-1', status: 'APPROVED' }],
};
const fitting = {
  userId: 'shopper-1', access: { byShare: true }, measurements: { shoulderWidth: 43 },
  preferredLengthUnit: 'CM', notes: 'Private free-form notes must not be shown',
};

describe('brand shared fitting reader', () => {
  it('opens the explicitly granted fitting from the owner profile and clears it on reentry after revoke', async () => {
    requests.getShares.mockResolvedValueOnce(approved).mockResolvedValueOnce({ sharesReceived: [] });
    requests.getPublicProfile.mockResolvedValueOnce(fitting);
    render(<SharedFittingsReader ownerId="shopper-1" viewerId="brand-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'View shared fittings' }));
    expect(await screen.findByText('43')).toBeInTheDocument();
    expect(screen.queryByText(fitting.notes)).not.toBeInTheDocument();
    expect(requests.getPublicProfile).toHaveBeenLastCalledWith('shopper-1', expect.any(AbortSignal));
    fireEvent.focus(window);
    await waitFor(() => expect(screen.queryByText('43')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'View shared fittings' })).not.toBeInTheDocument();
  });

  it('hides access from a different recipient even if a distinct grant exists', async () => {
    requests.getPublicProfile.mockClear();
    requests.getShares.mockResolvedValueOnce(approved);
    render(<SharedFittingsReader ownerId="shopper-1" viewerId="other-brand" />);
    await waitFor(() => expect(requests.getShares).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'View shared fittings' })).not.toBeInTheDocument();
    expect(requests.getPublicProfile).not.toHaveBeenCalled();
  });

  it('does not render a public-only response after a grant has been revoked', async () => {
    requests.getShares.mockResolvedValueOnce(approved);
    requests.getPublicProfile.mockResolvedValueOnce({ ...fitting, access: { byShare: false, byPublicVisibility: true } });
    render(<SharedFittingsReader ownerId="shopper-1" viewerId="brand-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'View shared fittings' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Shared fittings' })).not.toBeInTheDocument());
    expect(screen.queryByText('43')).not.toBeInTheDocument();
  });

  it('ignores a delayed fitting response across revoke and regrant until a fresh explicit read', async () => {
    requests.getShares.mockReset();
    requests.getPublicProfile.mockReset();
    requests.getShares.mockResolvedValueOnce(approved)
      .mockResolvedValueOnce({ sharesReceived: [] })
      .mockResolvedValueOnce(approved);
    let resolveStale!: (value: typeof fitting) => void;
    const stale = new Promise<typeof fitting>((resolve) => { resolveStale = resolve; });
    requests.getPublicProfile.mockReturnValueOnce(stale)
      .mockResolvedValueOnce({ ...fitting, measurements: { shoulderWidth: 44 } });

    render(<SharedFittingsReader ownerId="shopper-1" viewerId="brand-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'View shared fittings' }));
    await waitFor(() => expect(requests.getPublicProfile).toHaveBeenCalledTimes(1));
    const signal = requests.getPublicProfile.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);

    await act(async () => { fireEvent.focus(window); });
    expect(requests.getShares).toHaveBeenCalledTimes(2);
    expect(signal.aborted).toBe(true);
    expect(screen.queryByRole('region', { name: 'Shared fittings' })).not.toBeInTheDocument();

    await act(async () => { fireEvent.focus(window); });
    const available = await screen.findByRole('button', { name: 'View shared fittings' });
    expect(requests.getShares).toHaveBeenCalledTimes(3);
    expect(available).toHaveAttribute('aria-expanded', 'false');

    await act(async () => { resolveStale(fitting); await stale; });
    expect(requests.getPublicProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('43')).not.toBeInTheDocument();
    expect(screen.queryByText(fitting.notes)).not.toBeInTheDocument();
    expect(available).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(available);
    expect(await screen.findByText('44')).toBeInTheDocument();
    expect(requests.getPublicProfile).toHaveBeenCalledTimes(2);
    expect(requests.getPublicProfile.mock.calls[1][1]).not.toBe(signal);
    expect(screen.queryByText('43')).not.toBeInTheDocument();
    expect(screen.queryByText(fitting.notes)).not.toBeInTheDocument();
  });
});
