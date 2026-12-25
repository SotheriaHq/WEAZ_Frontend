import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ErrorPage from '@/pages/ErrorPage';

const recovery = vi.hoisted(() => ({ attempt: vi.fn(() => true), error: new Error('Failed to fetch dynamically imported module') }));
vi.mock('react-router-dom', () => ({
  useRouteError: () => recovery.error,
  isRouteErrorResponse: () => false,
  useNavigate: () => vi.fn(),
}));
vi.mock('@/utils/staleBundle', () => ({
  STALE_BUNDLE_SESSION_KEYS: { router: 'router-budget' },
  shouldRecoverFromStaleBundle: () => true,
  recoverFromStaleBundle: () => recovery.attempt(),
}));
vi.mock('@/observability/sentry', () => ({ captureClientException: vi.fn() }));

beforeEach(() => recovery.attempt.mockClear());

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
