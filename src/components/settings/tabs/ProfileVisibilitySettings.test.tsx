import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileVisibilitySettings from './ProfileVisibilitySettings';

const fixture = vi.hoisted(() => ({
  profile: { id: 'test-actor', type: 'REGULAR' },
  identity: 'test-actor:USER',
  scope: 1,
  get: vi.fn(),
  patch: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('react-redux', () => ({ useSelector: () => fixture.profile }));
vi.mock('@/api/httpClient', () => ({
  apiClient: { get: fixture.get, patch: fixture.patch },
  getApiSecurityIdentity: () => fixture.identity,
  getApiSessionScope: () => fixture.scope,
}));
vi.mock('sonner', () => ({ toast: { success: fixture.success, error: fixture.error } }));

const profileResponse = (profileVisibility: string) => ({ data: { data: { profileVisibility, showUsername: true, showLocation: false } } });
const visibilityResponse = (profileVisibility: string) => ({ data: { data: { profileVisibility } } });
const getSwitch = () => screen.getByRole('switch', { name: /Public profile/ });

describe('Profile visibility', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fixture.profile = { id: 'test-actor', type: 'REGULAR' };
    fixture.identity = 'test-actor:USER';
    fixture.scope = 1;
  });

  it.each(['UNLOCKED', 'LOCKED'] as const)('presents one Patches switch, reflects %s and preserves the existing visibility update contract', async visibility => {
    fixture.get.mockResolvedValue(profileResponse(visibility));
    const next = visibility === 'UNLOCKED' ? 'LOCKED' : 'UNLOCKED';
    fixture.patch.mockResolvedValue(visibilityResponse(next));
    render(<ProfileVisibilitySettings />);
    const toggle = await screen.findByRole('switch', { name: /Public profile/ });
    const section = screen.getByRole('heading', { name: 'Patches list' }).closest('[data-settings-section]')!;
    expect(within(section as HTMLElement).getAllByRole('switch')).toHaveLength(1);
    expect(within(section as HTMLElement).queryByRole('button', { name: /Enable/ })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-checked', String(visibility === 'UNLOCKED'));
    expect(screen.getByRole('switch', { name: /Show my username/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: /Show my location/ })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    await waitFor(() => expect(getSwitch()).toHaveAttribute('aria-checked', String(next === 'UNLOCKED')));
    expect(fixture.patch).toHaveBeenCalledWith('/users/me/profile-visibility', { profileVisibility: next }, { _authScope: 1, _securityIdentity: 'test-actor:USER' });
    expect(getSwitch()).toHaveAccessibleDescription(next === 'LOCKED' ? /Private — only you/ : /Public — anyone/);
  });

  it('keeps confirmed state until a save succeeds, blocks rapid duplicate writes and retains prior state on failed save', async () => {
    fixture.get.mockResolvedValue(profileResponse('UNLOCKED'));
    let reject!: (error: Error) => void;
    fixture.patch.mockReturnValue(new Promise((_, fail) => { reject = fail; }));
    render(<ProfileVisibilitySettings />);
    const toggle = await screen.findByRole('switch', { name: /Public profile/ });
    await act(async () => { fireEvent.click(toggle); fireEvent.click(toggle); });
    expect(fixture.patch).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toHaveAttribute('aria-busy', 'true');
    expect(toggle).toBeDisabled();
    await act(async () => { reject(new Error('update rejected')); });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).not.toBeDisabled();
    expect(fixture.error).toHaveBeenCalledWith('Failed to update visibility.');
    expect(fixture.success).not.toHaveBeenCalled();
  });

  it('does not assert Public when reads fail or the update response cannot confirm privacy', async () => {
    fixture.get.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(profileResponse('LOCKED')).mockResolvedValue(profileResponse('UNLOCKED'));
    fixture.patch.mockResolvedValue({ data: {} });
    render(<ProfileVisibilitySettings />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load/);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const toggle = await screen.findByRole('switch', { name: /Public profile/ });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(await screen.findByText('Profile visibility could not be confirmed.')).toBeVisible();
    expect(screen.queryByRole('switch', { name: /Public profile/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload visibility' }));
    expect(await screen.findByRole('switch', { name: /Public profile/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('discards an earlier actor save after the account changes', async () => {
    fixture.get.mockResolvedValueOnce(profileResponse('UNLOCKED')).mockResolvedValue(profileResponse('UNLOCKED'));
    let resolve!: (result: unknown) => void;
    fixture.patch.mockReturnValue(new Promise(result => { resolve = result; }));
    const { rerender } = render(<ProfileVisibilitySettings />);
    fireEvent.click(await screen.findByRole('switch', { name: /Public profile/ }));
    fixture.profile = { id: 'second-actor', type: 'REGULAR' };
    fixture.identity = 'second-actor:USER';
    fixture.scope = 2;
    rerender(<ProfileVisibilitySettings />);
    expect(await screen.findByRole('switch', { name: /Public profile/ })).toHaveAttribute('aria-checked', 'true');
    await act(async () => { resolve(visibilityResponse('LOCKED')); });
    expect(getSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(fixture.success).not.toHaveBeenCalled();
    expect(fixture.patch).toHaveBeenCalledTimes(1);
  });

  it('does not show shopper Patches controls to a brand', async () => {
    fixture.profile.type = 'BRAND';
    fixture.get.mockResolvedValue(profileResponse('UNLOCKED'));
    render(<ProfileVisibilitySettings />);
    expect(await screen.findByRole('switch', { name: /Show my username/ })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Patches list' })).not.toBeInTheDocument();
    expect(fixture.patch).not.toHaveBeenCalled();
  });
});
