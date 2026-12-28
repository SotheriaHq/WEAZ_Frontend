import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ErrorPage from '@/pages/ErrorPage';

const recovery = vi.hoisted(() => ({ attempt: vi.fn(() => true), offline: false, error: new Error('Failed to fetch dynamically imported module') as Error }));
vi.mock('react-router-dom', () => ({
  useRouteError: () => recovery.error,
  isRouteErrorResponse: () => false,
  useNavigate: () => vi.fn(),
}));
vi.mock('@/utils/staleBundle', () => ({
  STALE_BUNDLE_SESSION_KEYS: { router: 'router-budget' },
  isOffline: () => recovery.offline,
  isStaleBundleError: (value: unknown) =>
    value instanceof Error && value.message.includes('dynamically imported module'),
  shouldRecoverFromStaleBundle: () => true,
  recoverFromStaleBundle: () => recovery.attempt(),
}));
vi.mock('@/observability/sentry', () => ({ captureClientException: vi.fn() }));

beforeEach(() => {
  recovery.attempt.mockClear();
  recovery.offline = false;
  recovery.error = new Error('Failed to fetch dynamically imported module');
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

it('describes an exhausted stale release as an update, not as being offline', () => {
  recovery.attempt.mockReturnValue(false);
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'ARU has been updated' })).toBeInTheDocument();
  expect(screen.queryByText('Connection Lost')).not.toBeInTheDocument();
  expect(screen.queryByText(/currently offline/i)).not.toBeInTheDocument();
});

it('shows the moving brand mark instead of an emoji on the update screen', () => {
  recovery.attempt.mockReturnValue(false);
  const { container } = render(<ErrorPage />);
  const mark = screen.getByRole('status', { name: 'ARU' });
  expect(mark.parentElement?.style.color).toContain('--wiez-brand-mark-ondark');
  expect(mark.innerHTML).toContain('animate-wiez-rise');
  expect(container.textContent).not.toContain('✨');
});

it('keeps the emoji on the other error screens', () => {
  recovery.attempt.mockReturnValue(false);
  recovery.offline = true;
  render(<ErrorPage />);
  expect(screen.getByText('📡')).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'ARU' })).not.toBeInTheDocument();
});

it('still reports a real lost connection as offline', () => {
  recovery.attempt.mockReturnValue(false);
  recovery.offline = true;
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'Connection Lost' })).toBeInTheDocument();
});

it('keeps an online network failure on the connection message', () => {
  recovery.attempt.mockReturnValue(false);
  recovery.error = new Error('NetworkError when attempting to fetch resource.');
  render(<ErrorPage />);
  expect(screen.getByRole('heading', { name: 'Connection Lost' })).toBeInTheDocument();
});
