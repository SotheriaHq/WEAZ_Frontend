import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, chart: vi.fn() }));
vi.mock('react-redux', () => ({ useSelector: (select: (root: unknown) => unknown) => select({ user: { profile: state.profile } }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('@/components/settings/useSecurityEmailStepUp', () => ({
  useSecurityEmailStepUp: () => ({ request: vi.fn(), dialog: null }), isProtectedSecurityEmail: () => false,
}));
vi.mock('@/components/settings/SecurityDevicesPanel', () => ({ SecurityDevicesPanel: () => null }));
vi.mock('@/components/settings/MfaSettingsPanel', () => ({ MfaSettingsPanel: () => null }));
vi.mock('@/api/AuthApi', () => ({ AuthApi: {} }));
vi.mock('@/api/AdminApi', () => ({ adminEmailChangeApi: { getMyRequest: vi.fn().mockResolvedValue(null) } }));
vi.mock('@/api/NotificationsApi', () => ({ NotificationsApi: { getEmailSettings: vi.fn().mockResolvedValue({ scenarios: {} }) } }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: { getDisplayChartPreference: state.chart, updateDisplayChartPreference: vi.fn() } }));

import AccountSecuritySettings from './AccountSecuritySettings';

beforeEach(() => { state.chart.mockReset().mockResolvedValue({ displayChartFamily: 'US', updatedAtMs: 1 }); });
afterEach(cleanup);

it('offers a shopper the size chart they chose', async () => {
  state.profile = { id: 'u1', type: 'REGULAR', role: 'User', email: 'shopper@example.com' };
  render(<MemoryRouter><AccountSecuritySettings /></MemoryRouter>);
  expect(screen.getByText('Preferred Size Chart')).toBeInTheDocument();
  await waitFor(() => expect(state.chart).toHaveBeenCalledTimes(1));
});

it.each([
  { id: 'b1', type: 'BRAND', role: 'User', email: 'brand@example.com' },
  { id: 'a1', type: 'REGULAR', role: 'Admin', email: 'staff@example.com' },
])('neither asks for nor offers it to $type $role', (profile) => {
  state.profile = profile;
  render(<MemoryRouter><AccountSecuritySettings /></MemoryRouter>);
  expect(screen.queryByText('Preferred Size Chart')).toBeNull();
  expect(state.chart).not.toHaveBeenCalled();
});
