import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const search = vi.hoisted(() => vi.fn());
vi.mock('@/api/SearchApi', () => ({ default: { search } }));
vi.mock('@/components/ui/OverlayPortal', () => ({ OverlayPortal: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

import EndUserSizeFitQuickShareModal from './EndUserSizeFitQuickShareModal';
import { shareFittingsError } from './shareFittingsError';

const refusal = (status: number, message: string) => ({ response: { status, data: { message } } });
const open = (onShare: (payload: unknown) => Promise<void>) => render(
  <EndUserSizeFitQuickShareModal open saving={false} sharePolicy="REQUIRE_PERMISSION" shares={null}
    onClose={vi.fn()} onShare={onShare} onRespond={async () => {}} />,
);

describe('sharing fittings', () => {
  afterEach(() => { cleanup(); search.mockReset(); });

  it.each([
    [refusal(404, 'Target user not found'), /can't find that person/],
    [refusal(400, 'Cannot share size fit with the profile owner'), /can't share with yourself/],
    [refusal(500, 'Internal server error'), /couldn't share your fittings/],
    [new Error('Network Error'), /couldn't share your fittings/],
  ])('says in plain words why a share was refused', (error, words) => {
    expect(shareFittingsError(error)).toMatch(words);
  });

  it('keeps the name that was typed and shows the reason beside it', async () => {
    search.mockResolvedValue({ items: [] });
    open(vi.fn().mockRejectedValue(refusal(404, 'Target user not found')));
    const field = screen.getByRole('textbox', { name: 'Username or email' });
    fireEvent.change(field, { target: { value: 'nobody' } });
    fireEvent.click(screen.getByRole('button', { name: 'Share fittings' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't find that person/);
    expect(field).toHaveValue('nobody');
  });

  it('shows one @ and shares with the username that was picked', async () => {
    search.mockResolvedValue({ items: [
      { id: 'b1', title: 'The 02 Liners', subtitle: '@the02liners' },
      { id: 'b2', title: 'No username', subtitle: null },
    ] });
    const onShare = vi.fn().mockResolvedValue(undefined);
    open(onShare);
    fireEvent.change(screen.getByRole('textbox', { name: 'Username or email' }), { target: { value: 'liners' } });
    expect(await screen.findByText('@the02liners')).toBeInTheDocument();
    expect(screen.queryByText('No username')).toBeNull();
    fireEvent.click(screen.getByText('@the02liners'));
    expect(screen.getByRole('textbox', { name: 'Username or email' })).toHaveValue('the02liners');
    fireEvent.click(screen.getByRole('button', { name: 'Share fittings' }));
    await waitFor(() => expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ targetUserIdentifier: 'the02liners' })));
  });
});
