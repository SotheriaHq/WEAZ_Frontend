import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Page from './BrandReviewsDashboardPage';
import navbarSource from '@/components/Navbar.tsx?raw';
import scaffoldSource from '@/components/studio/StudioScaffold.tsx?raw';
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => null }));

const mocks = vi.hoisted(() => ({
  state: { data: undefined as unknown, loading: false, error: null as Error | null },
  refetch: vi.fn(async () => {}),
  report: vi.fn(),
}));
vi.mock('@/hooks/useCachedResource', () => ({ useCachedResource: () => ({ ...mocks.state, refetch: mocks.refetch }) }));
vi.mock('@/api/ReviewApi', () => ({ default: { getBrandLifecycleDashboard: vi.fn(), reportBrandLifecycleReview: mocks.report } }));

const review = { id: 'synthetic-review', reviewer: { displayName: 'Long sample reviewer name' }, targetType: 'PRODUCT', target: { name: 'Very long product title that must not truncate' }, rating: 5, satisfaction: 'HAPPY', verifiedPurchase: true, reviewText: 'Synthetic review only', createdAt: '2026-01-01T12:00:00Z', status: 'APPROVED' };
const dto = {
  items: [review],
  summary: { averageRating: 4.8, reviewCount: 123, flaggedCount: 4, hiddenCount: 2, pendingModerationCount: 8 },
  breakdown: { targets: [{ targetType: 'PRODUCT', targetId: 'synthetic-target', name: 'Long target title', reviewCount: 123, averageRating: 4.8 }] },
};

describe('compact Studio Reviews', () => {
  beforeEach(() => {
    mocks.state = { data: dto, loading: false, error: null };
    mocks.refetch.mockClear();
    mocks.report.mockClear();
  });

  it('shows actual metrics and reviewer content, with policy and filters available in disclosures', async () => {
    render(<Page />);
    expect(screen.getByRole('heading', { name: 'Reviews' })).toBeInTheDocument();
    const metrics = screen.getByRole('region', { name: 'Review metrics' });
    expect(metrics).toHaveTextContent('4.8/5');
    expect(metrics).toHaveTextContent('123');
    expect(metrics).toHaveTextContent('Flagged');
    expect(await screen.findByText('Synthetic review only')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('About reviews'));
    expect(screen.getByText(/cannot hide or delete buyer reviews/)).toBeVisible();
    fireEvent.click(screen.getByText('Filters', { exact: true }));
    expect(screen.getByText('Status', { exact: true })).toBeVisible();
    fireEvent.click(screen.getByText('Target breakdown (1)'));
    expect(screen.getByText('Long target title')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /PRODUCT Long target title/ }));
    expect(screen.getByText('Target: Long target title')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByText('Target: Long target title')).not.toBeInTheDocument();
  });

  it('does not present an unavailable or empty average as a fabricated rating', async () => {
    mocks.state = { data: { ...dto, items: [], summary: { ...dto.summary, averageRating: 0, reviewCount: 0 }, breakdown: { targets: [] } }, loading: false, error: null };
    const { rerender } = render(<Page />);
    expect(await screen.findByText('No lifecycle reviews match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Review metrics' })).not.toHaveTextContent('0.0/5');
    mocks.state = { data: undefined, loading: false, error: new Error('Unavailable') };
    rerender(<Page />);
    expect(screen.getByText('Reviews could not load')).toBeInTheDocument();
    expect(screen.queryByText('No lifecycle reviews match these filters.')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Review metrics' })).not.toHaveTextContent('123');
  });

  it('preserves refresh and safe report dialog without mutating from opening or cancel', async () => {
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(mocks.refetch).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: /^Report$/ }));
    expect(screen.getByRole('dialog', { name: 'Report review' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.report).not.toHaveBeenCalled();
  });
});

it('scopes compact logo and bell suppression to Studio Reviews', () => {
  expect(scaffoldSource).toContain("active === 'reviews' ? 'Reviews'");
  expect(scaffoldSource).toContain("secondaryPageLogo={active === 'finance' || active === 'reviews'}");
  expect(navbarSource).toContain("!hideStandaloneNotifications");
  expect(navbarSource).toContain("|| isStudioProfileMenu");
  expect(navbarSource).toContain("showName={false}");
  expect(navbarSource).toContain('isNotificationsPage');
});
