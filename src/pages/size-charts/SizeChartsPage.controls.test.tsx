import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import SizeChartsPage from './SizeChartsPage';

const api = vi.hoisted(() => ({
  getDisplayChartPreference: vi.fn().mockResolvedValue({ displayChartFamily: 'UK', updatedAtMs: 1 }),
  updateDisplayChartPreference: vi.fn(),
}));
const actor = vi.hoisted(() => ({
  isAuthenticated: true, profile: { id: 'fixture-shopper' } as { id: string } | null,
  loading: false, restoring: false, sessionUnconfirmed: false,
}));
vi.mock('react-redux', async importOriginal => ({
  ...await importOriginal<typeof import('react-redux')>(),
  useSelector: (selector: (state: unknown) => unknown) => selector({ user: actor }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ loading: actor.loading, restoring: actor.restoring, sessionUnconfirmed: actor.sessionUnconfirmed }),
}));
beforeEach(() => {
  actor.isAuthenticated = true; actor.profile = { id: 'fixture-shopper' };
  actor.loading = false; actor.restoring = false; actor.sessionUnconfirmed = false;
  api.getDisplayChartPreference.mockClear(); api.updateDisplayChartPreference.mockClear();
});
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: api }));
vi.mock('@/components/sizing/MeasurementGuideWorkspace', () => ({ default: () => null }));

it('keeps active measurement units neutral and indicates the current preference without a tinted card', async () => {
  render(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  await waitFor(() => expect(api.getDisplayChartPreference).toHaveBeenCalled());
  const group = screen.getByRole('group', { name: 'Measurement units' });
  const cm = within(group).getByRole('button', { name: 'Centimeters (cm)' });
  const inches = within(group).getByRole('button', { name: 'Inches (in)' });
  for (const button of [cm, inches]) expect(button).toHaveClass('bg-transparent', 'border-0');
  expect(cm).toHaveAttribute('aria-pressed', 'true');
  expect(cm.firstElementChild).toHaveClass('scale-[1.08]');
  expect(inches.firstElementChild).not.toHaveClass('scale-[1.08]');
  expect(screen.getAllByText('Unit: CM')).toHaveLength(2);
  fireEvent.click(inches);
  expect(cm).toHaveAttribute('aria-pressed', 'false');
  expect(inches).toHaveAttribute('aria-pressed', 'true');
  expect(inches.firstElementChild).toHaveClass('scale-[1.08]');
  expect(cm.firstElementChild).not.toHaveClass('scale-[1.08]');
  expect(screen.getAllByText('Unit: IN')).toHaveLength(2);
  const marker = screen.getByText('Current preference:');
  const card = marker.closest('[aria-current="true"]');
  expect(card).toBeTruthy();
  expect(card?.className).not.toMatch(/purple|violet|fuchsia/);
  expect(api.updateDisplayChartPreference).not.toHaveBeenCalled();
});

it('uses UK for a guest and keeps chart exploration local without protected reads or writes', async () => {
  actor.isAuthenticated = false; actor.profile = null;
  render(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  expect(screen.getByText('Active Preference: UK')).toBeVisible();
  expect(api.getDisplayChartPreference).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'International Chart Family' }));
  fireEvent.click(await screen.findByRole('option', { name: 'US', exact: true }));
  expect(screen.getByText('Active Preference: US')).toBeVisible();
  expect(api.getDisplayChartPreference).not.toHaveBeenCalled();
  expect(api.updateDisplayChartPreference).not.toHaveBeenCalled();
});

it('does not read preference during session restoration, then restores the authenticated path', async () => {
  actor.restoring = true;
  const view = render(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  expect(api.getDisplayChartPreference).not.toHaveBeenCalled();
  actor.restoring = false;
  view.rerender(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  await waitFor(() => expect(api.getDisplayChartPreference).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: 'International Chart Family' }));
  fireEvent.click(await screen.findByRole('option', { name: 'US', exact: true }));
  expect(api.updateDisplayChartPreference).toHaveBeenCalledWith(expect.objectContaining({ displayChartFamily: 'US' }));
});

it('conceals the previous confirmed actor preference immediately on a direct actor switch and rejects stale reads', async () => {
  api.getDisplayChartPreference.mockResolvedValueOnce({ displayChartFamily: 'US', updatedAtMs: 1 });
  let finishB!: (value: { displayChartFamily: string; updatedAtMs: number }) => void;
  api.getDisplayChartPreference.mockImplementationOnce(() => new Promise(resolve => { finishB = resolve; }));
  const view = render(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  expect(await screen.findByText('Active Preference: US')).toBeVisible();
  actor.profile = { id: 'fixture-shopper-b' };
  view.rerender(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  expect(screen.getByText('Active Preference: UK')).toBeVisible();
  expect(screen.queryByText('Active Preference: US')).not.toBeInTheDocument();
  expect(api.getDisplayChartPreference).toHaveBeenCalledTimes(2);
  // B has not returned. A third viewer must not inherit either A or late B.
  actor.profile = { id: 'fixture-shopper-c' };
  view.rerender(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  await waitFor(() => expect(api.getDisplayChartPreference).toHaveBeenCalledTimes(3));
  await act(async () => finishB({ displayChartFamily: 'US', updatedAtMs: 2 }));
  expect(screen.getByText('Active Preference: UK')).toBeVisible();
  expect(screen.queryByText('Active Preference: US')).not.toBeInTheDocument();
  expect(api.updateDisplayChartPreference).not.toHaveBeenCalled();
});
