import { beforeAll, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VerifiedBrandBadge, { MIN_LEGIBLE_SEAL_SIZE } from '@/components/brand/VerifiedBrandBadge';
import StoreStatusBadge, { resolveStoreAvailabilityState } from '@/components/brand/StoreStatusBadge';
import SubscriptionTierBadge, { resolveSubscriptionTierBadge } from '@/components/brand/SubscriptionTierBadge';
import ProfileHeader from '@/components/catalog/ProfileHeader';
import BrandWordmark from '@/components/brand/BrandWordmark';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('Phase 5 Verification, Store Availability & Membership Tier Badges', () => {
  it('enforces MIN_LEGIBLE_SEAL_SIZE >= 20px and renders canonical verification-seal', () => {
    render(
      <MemoryRouter>
        <VerifiedBrandBadge size={12} label="Verified brand" />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Verified brand' });
    const svg = link.querySelector('svg[data-aru-icon="verification-seal"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-aru-active')).toBe('true');
    expect(Number(svg?.getAttribute('width'))).toBeGreaterThanOrEqual(MIN_LEGIBLE_SEAL_SIZE);
    expect(MIN_LEGIBLE_SEAL_SIZE).toBe(20);
  });

  it('never renders positive verified seal when verificationBadgeVisible is false (unverified, pending, rejected, revoked)', () => {
    const baseProfile = {
      id: 'brand-1',
      username: 'atelier',
      firstName: 'Lagos',
      lastName: 'Atelier',
      verificationBadgeVisible: false,
      isVerifiedBrand: false,
      tierKey: 'IGWE',
      storeStatus: 'OPEN' as const,
      isOwner: false,
      profileVisibility: 'UNLOCKED' as const,
    };

    const { container, rerender } = render(
      <MemoryRouter>
        <ProfileHeader profile={baseProfile} isStoreOpen />
      </MemoryRouter>,
    );
    expect(container.querySelector('svg[data-aru-icon="verification-seal"]')).toBeNull();
    expect(container.querySelector('svg[data-aru-icon="store-open"]')).toBeTruthy();
    expect(container.querySelector('svg[data-aru-icon="igwe"]')).toBeTruthy();

    rerender(
      <MemoryRouter>
        <ProfileHeader
          profile={{ ...baseProfile, verificationBadgeVisible: true, isVerifiedBrand: true }}
          isStoreOpen
        />
      </MemoryRouter>,
    );
    expect(container.querySelector('svg[data-aru-icon="verification-seal"]')).toBeTruthy();
  });


  it('renders every paint in an unverified Brand Profile availability seal in neutral gray', () => {
    const profile = {
      id: 'brand-1',
      username: 'atelier',
      firstName: 'Lagos',
      lastName: 'Atelier',
      verificationBadgeVisible: false,
      isVerifiedBrand: false,
      storeStatus: 'CLOSED' as const,
      isOwner: false,
      profileVisibility: 'UNLOCKED' as const,
    };
    const colorsFrom = (node: Element) => [...node.querySelectorAll('[fill], [stroke], [stop-color]')]
      .flatMap(element => ['fill', 'stroke', 'stop-color'].map(key => element.getAttribute(key)))
      .filter((value): value is string => Boolean(value && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)));

    const { container, rerender } = render(
      <MemoryRouter><ProfileHeader profile={profile} isStoreOpen={false} /></MemoryRouter>,
    );
    const closed = container.querySelector('svg[data-aru-icon="store-closed"]')!;
    expect(closed).toHaveAttribute('data-aru-active', 'false');
    const colors = colorsFrom(closed);
    expect(colors.length).toBeGreaterThanOrEqual(10);
    colors.forEach(hex => {
      expect(hex.slice(1, 3)).toBe(hex.slice(3, 5));
      expect(hex.slice(3, 5)).toBe(hex.slice(5, 7));
    });

    rerender(
      <MemoryRouter>
        <ProfileHeader profile={{ ...profile, isVerifiedBrand: true }} isStoreOpen={false} />
      </MemoryRouter>,
    );
    const verifiedClosed = container.querySelector('svg[data-aru-icon="store-closed"]')!;
    expect(verifiedClosed).toHaveAttribute('data-aru-active', 'true');
    expect(colorsFrom(verifiedClosed)).toContain('#b5952f');
  });

  it('distinguishes OPEN, CLOSED, and LIMITED store states independently from verification and handles unknown gracefully', () => {
    expect(resolveStoreAvailabilityState({ storeStatus: 'OPEN', isStoreOpen: false })).toBe('OPEN');
    expect(resolveStoreAvailabilityState({ storeStatus: 'CLOSED', isStoreOpen: true })).toBe('CLOSED');
    expect(resolveStoreAvailabilityState({ storeStatus: 'PENDING_VERIFICATION', isStoreOpen: false })).toBe('LIMITED');
    expect(resolveStoreAvailabilityState({ storeStatus: 'LIMITED' })).toBe('LIMITED');
    expect(resolveStoreAvailabilityState({ storeStatus: 'UNAVAILABLE' })).toBe('LIMITED');
    expect(resolveStoreAvailabilityState({ storeStatus: 'CUSTOM_ONLY' })).toBe('LIMITED');
    expect(resolveStoreAvailabilityState({ storeStatus: null, isStoreOpen: true })).toBe('OPEN');
    expect(resolveStoreAvailabilityState({ storeStatus: null, isStoreOpen: false })).toBe('CLOSED');
    expect(resolveStoreAvailabilityState({ storeStatus: 'SOMETHING_UNEXPECTED' })).toBe('UNKNOWN');
    expect(resolveStoreAvailabilityState({})).toBe('UNKNOWN');

    const { container, rerender } = render(<StoreStatusBadge storeStatus="OPEN" showLabel fullText />);
    expect(container.querySelector('svg[data-aru-icon="store-open"]')).toBeTruthy();
    expect(screen.getByText('Store open')).toBeTruthy();

    rerender(<StoreStatusBadge storeStatus="CLOSED" showLabel fullText />);
    expect(container.querySelector('svg[data-aru-icon="store-closed"]')).toBeTruthy();
    expect(screen.getByText('Store closed')).toBeTruthy();

    rerender(<StoreStatusBadge storeStatus="PENDING_VERIFICATION" showLabel fullText />);
    expect(container.querySelector('svg[data-aru-icon="store-limited"]')).toBeTruthy();
    expect(screen.getByText('Store limited')).toBeTruthy();

    rerender(<StoreStatusBadge storeStatus="UNRECOGNIZED" />);
    expect(container.firstChild).toBeNull();
  });

  it('maps CREATIVE_FREE, ASO_OKE, ARU, IGWE cleanly and falls back safely for THREAD or unknown without wrong tier icon', () => {
    expect(resolveSubscriptionTierBadge('FREE').iconName).toBe('creative-free');
    expect(resolveSubscriptionTierBadge('CREATIVE_FREE').iconName).toBe('creative-free');
    expect(resolveSubscriptionTierBadge('ASO_OKE').iconName).toBe('aso-oke');
    expect(resolveSubscriptionTierBadge('aso-oke').iconName).toBe('aso-oke');
    expect(resolveSubscriptionTierBadge('ARU').iconName).toBe('aru');
    expect(resolveSubscriptionTierBadge('IGWE').iconName).toBe('igwe');
    expect(resolveSubscriptionTierBadge('THREAD').iconName).toBeNull();
    expect(resolveSubscriptionTierBadge('LEGACY').iconName).toBeNull();
    expect(resolveSubscriptionTierBadge('INVALID_TIER').iconName).toBeNull();
    expect(resolveSubscriptionTierBadge(undefined).iconName).toBeNull();

    const { container, rerender } = render(
      <>
        <SubscriptionTierBadge tierKey="CREATIVE_FREE" />
        <SubscriptionTierBadge tierKey="ASO_OKE" />
        <SubscriptionTierBadge tierKey="ARU" />
        <SubscriptionTierBadge tierKey="IGWE" />
        <SubscriptionTierBadge tierKey="THREAD" />
        <SubscriptionTierBadge tierKey="CORRUPTED_VALUE" />
      </>,
    );

    expect(container.querySelector('svg[data-aru-icon="creative-free"]')).toBeTruthy();
    expect(container.querySelector('svg[data-aru-icon="aso-oke"]')).toBeTruthy();
    expect(container.querySelector('svg[data-aru-icon="aru"]')).toBeTruthy();
    expect(container.querySelector('svg[data-aru-icon="igwe"]')).toBeTruthy();
    expect(container.querySelector('svg[data-aru-icon="verification-seal"]')).toBeNull();

    rerender(<SubscriptionTierBadge tierKey="CORRUPTED_VALUE" />);
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.getByText('CORRUPTED VALUE')).toBeTruthy();
  });

  it('keeps BrandWordmark app identity separate from the ARU subscription tier badge', () => {
    const { container } = render(
      <div>
        <BrandWordmark showName logoSize={22} />
        <SubscriptionTierBadge tierKey="ARU" />
      </div>,
    );
    expect(container.querySelector('svg[data-aru-icon="aru"]')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'ARU' })).toBeTruthy();
    expect(screen.getByText('POPULAR')).toBeTruthy();
  });
});
