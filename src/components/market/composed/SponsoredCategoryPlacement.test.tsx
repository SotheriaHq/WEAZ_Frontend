import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SponsoredCategoryPlacement } from './SponsoredCategoryPlacement';

const { getSponsoredPlacements, recordSponsoredExposure } = vi.hoisted(() => ({
  getSponsoredPlacements: vi.fn(),
  recordSponsoredExposure: vi.fn(),
}));

vi.mock('@/api/SponsoredPlacementApi', () => ({
  sponsorshipPilotEnabled: true,
  getSponsoredPlacements,
  recordSponsoredExposure,
}));

vi.mock('@/components/media/MediaRenderer', () => ({ MediaRenderer: () => null }));

const category = '00000000-0000-4000-8000-000000000001';
const productId = '00000000-0000-4000-8000-000000000002';
const id = '00000000-0000-4000-8000-000000000003';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(() => {
  getSponsoredPlacements.mockReset();
  recordSponsoredExposure.mockReset().mockResolvedValue(undefined);
});

describe('contextual Market placement', () => {
  it('does not request a placement offline or across multiple selected categories', () => {
    const view = render(<MemoryRouter><SponsoredCategoryPlacement online={false} categories={[category]} /></MemoryRouter>);
    view.rerender(<MemoryRouter><SponsoredCategoryPlacement online categories={[category, 'other']} /></MemoryRouter>);
    expect(getSponsoredPlacements).not.toHaveBeenCalled();
  });

  it('does not transmit counts without the server measurement permission', async () => {
    getSponsoredPlacements.mockResolvedValue([{
      id, productId, headline: 'Summer edit', label: 'Sponsored', measurementAllowed: false,
      imageUrl: null, validUntil: new Date(Date.now() + 30_000).toISOString(),
    }]);
    render(<MemoryRouter><SponsoredCategoryPlacement online categories={[category]} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('link', { name: 'Summer edit' }));
    expect(recordSponsoredExposure).not.toHaveBeenCalled();
  });

  it('labels the placement and records exposure only after visibility or a click', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    let onVisibility: IntersectionObserverCallback | undefined;
    const observer = { observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal('IntersectionObserver', class {
      constructor(handler: IntersectionObserverCallback) { onVisibility = handler; }
      observe = observer.observe;
      disconnect = observer.disconnect;
    });
    getSponsoredPlacements.mockResolvedValue([{ id, productId, headline: 'Summer edit', label: 'Sponsored', measurementAllowed: true, imageUrl: null, validUntil: new Date(Date.now() + 30_000).toISOString() }]);
    render(<MemoryRouter><SponsoredCategoryPlacement online categories={[category]} /></MemoryRouter>);
    const link = await screen.findByRole('link', { name: 'Summer edit' });
    expect(screen.getByText('Sponsored')).toBeTruthy();
    expect(link.getAttribute('href')).toBe(`/products/${productId}`);
    expect(recordSponsoredExposure).not.toHaveBeenCalled();
    await waitFor(() => expect(observer.observe).toHaveBeenCalled());
    expect(onVisibility).toBeDefined();
    const dispatch = (ratio: number) => act(() => onVisibility!(
      [{ isIntersecting: true, intersectionRatio: ratio }] as IntersectionObserverEntry[],
      observer as unknown as IntersectionObserver,
    ));
    dispatch(0.25);
    expect(recordSponsoredExposure).not.toHaveBeenCalled();
    visibility.mockReturnValue('hidden');
    dispatch(0.75);
    expect(recordSponsoredExposure).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    dispatch(0.75);
    dispatch(1);
    expect(recordSponsoredExposure).toHaveBeenCalledExactlyOnceWith(id, category, 'IMPRESSION');
    fireEvent.click(link);
    expect(recordSponsoredExposure).toHaveBeenLastCalledWith(id, category, 'CLICK');
  });
});
