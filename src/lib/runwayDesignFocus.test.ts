import { describe, expect, it } from 'vitest';
import { buildRunwayDesignFocusHref, classifyCollectionRoute, getRunwayDesignReturnTo } from './runwayDesignFocus';

describe('Runway design permalink routing', () => {
  it('carries the exact design and media into Runway without inventing a search', () => {
    const href = buildRunwayDesignFocusHref(
      'design-a',
      '?openMedia=media%2B2&commentId=comment-3&query=wrong&openDesign=wrong-design',
      '#gallery',
    );
    const url = new URL(href, 'https://aru.example');
    expect(url.pathname).toBe('/runway');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      feedMode: 'designFocus',
      anchorDesignId: 'design-a',
      anchorMediaId: 'media+2',
      commentId: 'comment-3',
    });
    expect(url.hash).toBe('#gallery');
  });

  it('uses same-site return state and does not accept a cross-site target', () => {
    expect(getRunwayDesignReturnTo({ returnTo: '/market?q=linen' })).toBe('/market?q=linen');
    expect(getRunwayDesignReturnTo({ returnTo: '//elsewhere.example' })).toBe('/runway');
    expect(getRunwayDesignReturnTo({ returnTo: '/\\elsewhere.example' })).toBe('/runway');
    expect(getRunwayDesignReturnTo(null)).toBe('/runway');
  });

  it('redirects only explicit design results and keeps real Store collections', () => {
    expect(classifyCollectionRoute({ domain: 'DESIGN', isAvailableInStore: true })).toBe('design');
    expect(classifyCollectionRoute({ domain: 'STORE' })).toBe('store');
    expect(classifyCollectionRoute({ isAvailableInStore: true })).toBe('store');
    expect(classifyCollectionRoute({ id: 'not-enough' })).toBe('unavailable');
    expect(classifyCollectionRoute(null)).toBe('unavailable');
  });
});
