import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ErrorPage from '@/pages/ErrorPage';

const recovery = vi.hoisted(() => ({ attempt: vi.fn(() => true), error: new Error('Failed to fetch dynamically imported module') as Error, offline: false }));
vi.mock('react-router-dom', () => ({
  useRouteError: () => recovery.error,
  isRouteErrorResponse: () => false,
  useNavigate: () => vi.fn(),
}));
vi.mock('@/utils/staleBundle', () => ({
  STALE_BUNDLE_SESSION_KEYS: { router: 'router-budget' },
  shouldRecoverFromStaleBundle: () => true,
  recoverFromStaleBundle: () => recovery.attempt(),
  isStaleBundleError: (value: unknown) => value instanceof Error && value.message.includes('dynamically imported module'),
  isOffline: () => recovery.offline,
}));
vi.mock('@/observability/sentry', () => ({ captureClientException: vi.fn() }));

beforeEach(() => {
  recovery.attempt.mockClear();
  recovery.error = new Error('Failed to fetch dynamically imported module');
  recovery.offline = false;
});

it('commits a single automatic router recovery even when StrictMode replays effects', () => {
  recovery.attempt.mockReturnValue(true);
  render(<React.StrictMode><ErrorPage /></React.StrictMode>);
  expect(recovery.attempt).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('heading',{name:'Updating ARU…'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Reload screen'})).toBeVisible();
});

it('shows visible terminal recovery controls if the navigation budget was exhausted', () => {
  recovery.attempt.mockReturnValue(false);
  render(<React.StrictMode><ErrorPage /></React.StrictMode>);
  expect(recovery.attempt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('heading',{name:'Updating ARU…'})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Try Again'})).toBeInTheDocument();
});

it('says ARU was updated, not offline, when an online tab cannot load a replaced page file', () => {
  recovery.attempt.mockReturnValue(false);
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'ARU was just updated' })).toBeInTheDocument();
  expect(screen.queryByText(/currently offline/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
});

it('keeps the offline message only when the browser reports it is offline', () => {
  recovery.attempt.mockReturnValue(false);
  recovery.offline = true;
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'Connection Lost' })).toBeInTheDocument();
});

it('does not claim the person is offline for an online request failure', () => {
  recovery.attempt.mockReturnValue(false);
  recovery.error = new Error('Network Error');
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'This page did not load' })).toBeInTheDocument();
  expect(screen.queryByText(/currently offline/)).not.toBeInTheDocument();
});
