import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HiddenContentSettings from './HiddenContentSettings';
import type { MarketPreferences } from '@/api/MarketApi';

const fixture = vi.hoisted(() => ({
  actor: 'shopper-1', scope: 1, identity: 'shopper-1:session-1:1:User',
  listeners: new Set<() => void>(),
  get: vi.fn(), update: vi.fn(), suppressions: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) => select({
    user: { isAuthenticated: true, profile: { id: fixture.actor } },
  }),
}));
vi.mock('@/api/httpClient', () => ({
  getApiSessionScope: () => fixture.scope,
  getApiSecurityIdentity: () => fixture.identity,
  subscribeAccessToken: (callback: () => void) => {
    fixture.listeners.add(callback);
    return () => fixture.listeners.delete(callback);
  },
}));
vi.mock('@/api/MarketApi', () => ({ default: {
  getMarketPreferences: fixture.get,
  updateMarketPreferences: fixture.update,
  getMarketSuppressions: fixture.suppressions,
  deleteMarketSuppression: vi.fn(), resetFeedPreferences: vi.fn(),
} }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const preferences = (overrides: Partial<MarketPreferences> = {}): MarketPreferences => ({
  personalization: true, regionalOptIn: false, declaredState: null,
  adultConfirmed: false, personalizationAvailable: false, regionalAvailable: false,
  ...overrides,
});
const page = () => <MemoryRouter><HiddenContentSettings /></MemoryRouter>;
const objection = () => screen.getByRole('switch', { name: "Don't personalise my Market" });
const directObjection = () => screen.getByRole('button', { name: 'Turn off Market personalisation' });
const scope = () => expect.objectContaining({ _authScope: fixture.scope, _securityIdentity: fixture.identity });

beforeEach(() => {
  fixture.actor = 'shopper-1';
  fixture.scope = 1;
  fixture.identity = 'shopper-1:session-1:1:User';
  fixture.get.mockReset(); fixture.update.mockReset(); fixture.suppressions.mockReset();
  fixture.get.mockResolvedValue(preferences());
  fixture.suppressions.mockResolvedValue([]);
});

describe('Market personalisation choice remains available for objection', () => {
  it('shows unavailable features without an adult gate and saves only an explicit opt-out', async () => {
    fixture.update.mockResolvedValue(preferences({ personalization: false }));
    render(page());
    expect(await screen.findByText(/currently unavailable. You can still save your opt-out/)).toBeVisible();
    expect(objection()).toBeEnabled();
    expect(objection()).not.toBeChecked();
    expect(screen.queryByRole('button', { name: "I'm 18 or over" })).not.toBeInTheDocument();
    fireEvent.click(objection());
    expect(await screen.findByText('Your personalisation opt-out is saved.')).toBeVisible();
    expect(fixture.update).toHaveBeenCalledExactlyOnceWith({ personalization: false }, scope());
    expect(objection()).toBeChecked();
    expect(objection()).toBeDisabled();
    expect(fixture.get).toHaveBeenCalledWith(expect.objectContaining({ session: scope() }));
  });

  it('keeps the objection available after GET fails and permits retry without changing consent', async () => {
    fixture.get.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(preferences());
    fixture.suppressions.mockRejectedValue(new Error('Independent list unavailable'));
    render(page());
    expect(await screen.findByRole('alert', { name: '' })).toHaveTextContent('Could not load your Market preferences');
    expect(directObjection()).toBeEnabled();
    expect(screen.queryByRole('switch', { name: "Don't personalise my Market" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Market preferences' }));
    await waitFor(() => expect(objection()).toBeEnabled());
    expect(fixture.update).not.toHaveBeenCalled();
    expect(screen.getByText('Unable to load hidden content right now.')).toBeVisible();
  });

  it('lets a user object on an unknown choice without an enable, and reports unsuccessful saves truthfully', async () => {
    fixture.get.mockResolvedValue(null);
    fixture.update.mockRejectedValueOnce(new Error('Save unavailable')).mockResolvedValueOnce(preferences({ personalization: false }));
    render(page());
    await screen.findByText(/current choice is unknown/);
    fireEvent.click(directObjection());
    expect(await screen.findByText('Could not save your Market preferences.')).toBeVisible();
    expect(screen.queryByText('Your personalisation opt-out is saved.')).not.toBeInTheDocument();
    expect(directObjection()).toBeEnabled();
    fireEvent.click(directObjection());
    expect(await screen.findByText('Your personalisation opt-out is saved.')).toBeVisible();
    expect(fixture.update.mock.calls).toHaveLength(2);
    for (const [payload, config] of fixture.update.mock.calls) {
      expect(payload).toEqual({ personalization: false });
      expect(config).toEqual(scope());
    }
    expect(objection()).toBeChecked();
  });

  it('does not claim an opt-out saved when the response is absent or unconfirmed', async () => {
    fixture.update.mockResolvedValue(null);
    render(page());
    await screen.findByRole('switch', { name: "Don't personalise my Market" });
    fireEvent.click(objection());
    expect(await screen.findByText(/Your saved choice could not be confirmed/)).toBeVisible();
    expect(await screen.findByText('Could not save your Market preferences.')).toBeVisible();
    expect(screen.queryByText('Your personalisation opt-out is saved.')).not.toBeInTheDocument();
    expect(directObjection()).toBeEnabled();
  });

  it('allows objection before adult confirmation even when features are available, but does not re-enable it', async () => {
    const available = preferences({ personalizationAvailable: true, regionalAvailable: true, declaredState: 'Lagos' });
    fixture.get.mockResolvedValue(available);
    fixture.update.mockResolvedValue({ ...available, personalization: false });
    render(page());
    expect(await screen.findByRole('button', { name: "I'm 18 or over" })).toBeVisible();
    expect(objection()).toBeEnabled();
    fireEvent.click(objection());
    expect(await screen.findByText('Your personalisation opt-out is saved.')).toBeVisible();
    expect(fixture.update).toHaveBeenCalledExactlyOnceWith({ personalization: false }, scope());
    expect(objection()).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Popular in your state' })).toBeDisabled();
  });

  it('permits disabling a stored regional choice while unavailable and without changing personalisation', async () => {
    fixture.get.mockResolvedValue(preferences({ regionalOptIn: true }));
    fixture.update.mockResolvedValue(preferences({ regionalOptIn: false }));
    render(page());
    const regional = await screen.findByRole('switch', { name: 'Popular in your state' });
    expect(regional).toBeChecked();
    expect(regional).toBeEnabled();
    fireEvent.click(regional);
    expect(await screen.findByText('Your Market preference is saved.')).toBeVisible();
    expect(fixture.update).toHaveBeenCalledExactlyOnceWith({ regionalOptIn: false }, scope());
    expect(regional).not.toBeChecked();
    expect(regional).toBeDisabled();
    expect(objection()).not.toBeChecked();
  });

  it('keeps a different confirmed server value visible without pretending the requested change was saved', async () => {
    fixture.get.mockResolvedValue(null);
    fixture.update.mockResolvedValue(preferences({ personalization: true }));
    render(page());
    await screen.findByText(/current choice is unknown/);
    fireEvent.click(directObjection());
    expect(await screen.findByText('Could not save your Market preferences.')).toBeVisible();
    expect(objection()).not.toBeChecked();
    expect(screen.queryByText('Your personalisation opt-out is saved.')).not.toBeInTheDocument();
  });

  it('ignores an older actor response after the session changes', async () => {
    let resolveOld!: (value: MarketPreferences) => void;
    fixture.suppressions.mockResolvedValueOnce([{ id: 'old-test-hidden', targetId: 'old-test-target', target: { name: 'Navy Silver Kaftan', brandName: 'The 02 Liners', image: null }, targetType: 'PRODUCT', suppressionType: 'HIDE_ITEM', createdAt: '2026-12-01T00:00:00Z' }]);
    fixture.get.mockImplementationOnce(() => new Promise<MarketPreferences>((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce(preferences({ personalization: false }));
    const view = render(page());
    await waitFor(() => expect(fixture.get).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Navy Silver Kaftan')).toBeVisible();
    expect(screen.getByText('The 02 Liners · Hidden item')).toBeVisible();
    expect(screen.queryByText('old-test-target')).not.toBeInTheDocument();
    act(() => {
      fixture.actor = 'shopper-2'; fixture.scope = 2; fixture.identity = 'shopper-2:session-2:1:User';
      for (const listener of fixture.listeners) listener();
    });
    view.rerender(page());
    await waitFor(() => expect(objection()).toBeChecked());
    expect(screen.queryByText('Navy Silver Kaftan')).not.toBeInTheDocument();
    await act(async () => { resolveOld(preferences()); });
    expect(objection()).toBeChecked();
    expect(fixture.update).not.toHaveBeenCalled();
  });

  it('waits for the profile to catch up before loading any preference or hidden list for a changed session', async () => {
    const view = render(page());
    await screen.findByRole('switch', { name: "Don't personalise my Market" });
    expect(fixture.get).toHaveBeenCalledTimes(1);
    expect(fixture.suppressions).toHaveBeenCalledTimes(1);
    act(() => {
      fixture.scope = 2; fixture.identity = 'shopper-2:session-2:1:User';
      for (const listener of fixture.listeners) listener();
    });
    expect(await screen.findByText('Refreshing your sign-in before loading Market preferences.')).toBeVisible();
    expect(fixture.get).toHaveBeenCalledTimes(1);
    expect(fixture.suppressions).toHaveBeenCalledTimes(1);
    expect(fixture.update).not.toHaveBeenCalled();
    fixture.actor = 'shopper-2';
    view.rerender(page());
    await screen.findByRole('switch', { name: "Don't personalise my Market" });
    expect(fixture.get).toHaveBeenCalledTimes(2);
    expect(fixture.suppressions).toHaveBeenCalledTimes(2);
  });

  it('does not display an old actor opt-out result after switching sessions', async () => {
    let resolveOld!: (value: MarketPreferences) => void;
    fixture.update.mockImplementationOnce(() => new Promise<MarketPreferences>((resolve) => { resolveOld = resolve; }));
    fixture.get.mockResolvedValue(preferences());
    const view = render(page());
    fireEvent.click(await screen.findByRole('switch', { name: "Don't personalise my Market" }));
    expect(fixture.update).toHaveBeenCalledExactlyOnceWith({ personalization: false }, scope());
    act(() => {
      fixture.actor = 'shopper-2'; fixture.scope = 2; fixture.identity = 'shopper-2:session-2:1:User';
      for (const listener of fixture.listeners) listener();
    });
    view.rerender(page());
    await waitFor(() => expect(objection()).not.toBeChecked());
    await act(async () => { resolveOld(preferences({ personalization: false })); });
    expect(objection()).not.toBeChecked();
    expect(screen.queryByText('Your personalisation opt-out is saved.')).not.toBeInTheDocument();
    expect(fixture.update).toHaveBeenCalledTimes(1);
  });
});
