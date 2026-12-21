import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/api/MarketApi', () => ({
  marketApi: { sendMarketSignalBatch: vi.fn() },
}));

import {
  DISCOVERY_TOUCH_LIMIT,
  DISCOVERY_TOUCH_TTL_MS,
  clearDiscoveryTouches,
  discoveryAttributionFor,
  recordDiscoveryTouch,
  withDiscoveryAttribution,
} from './discoveryAttribution';
import {
  __webMarketSignalQueueTestUtils,
  clearWebMarketSignalQueue,
  enqueueWebMarketSignal,
} from './marketSignalQueue';
import { OPTIONAL_OFF, OPTIONAL_ON, saveConsent } from '@/privacy/consent';

const open = (targetId: string, overrides: Record<string, unknown> = {}) => ({
  targetType: 'PRODUCT' as const,
  targetId,
  signalType: 'OPEN' as const,
  surface: 'MARKET_HOME' as const,
  sectionKey: 'fresh-drops',
  position: 3,
  ...overrides,
});

describe('discoveryAttribution', () => {
  beforeEach(() => {
    localStorage.clear();
    saveConsent(OPTIONAL_ON);
    __webMarketSignalQueueTestUtils.reset();
  });
  afterEach(() => {
    vi.useRealTimers();
    clearDiscoveryTouches();
  });

  it('attaches the section and position of the card that was opened', () => {
    enqueueWebMarketSignal(open('p1'), { screenContext: 'MARKET_HOME', sessionId: 's' });
    expect(withDiscoveryAttribution({ productId: 'p1', quantity: 1 }, 'PRODUCT', 'p1')).toEqual({
      productId: 'p1',
      quantity: 1,
      sourceSection: 'fresh-drops',
      sourcePosition: 3,
    });
    expect(discoveryAttributionFor('PRODUCT', 'p2')).toEqual({});
    expect(discoveryAttributionFor('COLLECTION', 'p1')).toEqual({});
  });

  it('records nothing without analytics consent and stops attaching when it is withdrawn', () => {
    saveConsent(OPTIONAL_OFF);
    enqueueWebMarketSignal(open('p1'), { screenContext: 'MARKET_HOME', sessionId: 's' });
    saveConsent(OPTIONAL_ON);
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({});

    enqueueWebMarketSignal(open('p1'), { screenContext: 'MARKET_HOME', sessionId: 's' });
    saveConsent(OPTIONAL_OFF);
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({});
  });

  it('forgets every touch on logout or consent withdrawal', () => {
    recordDiscoveryTouch(open('p1'));
    clearWebMarketSignalQueue();
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({});
  });

  it('sends only shapes the cart endpoint accepts', () => {
    recordDiscoveryTouch(open('bad-case', { sectionKey: 'Fresh_Drops' }));
    recordDiscoveryTouch(open('too-long', { sectionKey: 'a'.repeat(81) }));
    recordDiscoveryTouch(open('no-section', { sectionKey: undefined }));
    recordDiscoveryTouch(open('far', { position: 501 }));
    recordDiscoveryTouch(open('fraction', { position: 1.5 }));
    recordDiscoveryTouch(open('suggested', { sectionKey: null, suggestionBlockKey: 'because-you-saved' }));

    expect(discoveryAttributionFor('PRODUCT', 'bad-case')).toEqual({});
    expect(discoveryAttributionFor('PRODUCT', 'too-long')).toEqual({});
    expect(discoveryAttributionFor('PRODUCT', 'no-section')).toEqual({});
    expect(discoveryAttributionFor('PRODUCT', 'far')).toEqual({ sourceSection: 'fresh-drops' });
    expect(discoveryAttributionFor('PRODUCT', 'fraction')).toEqual({ sourceSection: 'fresh-drops' });
    expect(discoveryAttributionFor('PRODUCT', 'suggested')).toEqual({
      sourceSection: 'because-you-saved',
      sourcePosition: 3,
    });
  });

  it('counts acting on a card, not seeing it, and only for products and collections', () => {
    recordDiscoveryTouch(open('seen', { signalType: 'ITEM_IMPRESSION' }));
    recordDiscoveryTouch(open('brand', { targetType: 'BRAND' }));
    recordDiscoveryTouch(open('c1', { targetType: 'COLLECTION', signalType: 'CLICK' }));
    expect(discoveryAttributionFor('PRODUCT', 'seen')).toEqual({});
    expect(discoveryAttributionFor('PRODUCT', 'brand')).toEqual({});
    expect(discoveryAttributionFor('COLLECTION', 'c1')).toEqual({ sourceSection: 'fresh-drops', sourcePosition: 3 });
  });

  it('keeps the latest touch, lets explicit caller values win and expires old touches', () => {
    vi.useFakeTimers();
    recordDiscoveryTouch(open('p1'));
    recordDiscoveryTouch(open('p1', { sectionKey: 'trending', position: 0 }));
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({ sourceSection: 'trending', sourcePosition: 0 });
    expect(withDiscoveryAttribution({ sourceSection: 'pinned' }, 'PRODUCT', 'p1')).toEqual({
      sourceSection: 'pinned',
      sourcePosition: 0,
    });
    vi.advanceTimersByTime(DISCOVERY_TOUCH_TTL_MS + 1);
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({});
  });

  it('stays bounded, evicting the oldest touch first', () => {
    for (let i = 0; i <= DISCOVERY_TOUCH_LIMIT; i += 1) recordDiscoveryTouch(open('p' + i));
    expect(discoveryAttributionFor('PRODUCT', 'p0')).toEqual({});
    expect(discoveryAttributionFor('PRODUCT', 'p1')).toEqual({ sourceSection: 'fresh-drops', sourcePosition: 3 });
    expect(discoveryAttributionFor('PRODUCT', 'p' + DISCOVERY_TOUCH_LIMIT)).not.toEqual({});
  });
});
