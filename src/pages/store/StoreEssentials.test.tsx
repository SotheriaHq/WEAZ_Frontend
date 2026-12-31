import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StoreEssentials from './StoreEssentials';
import { getStoreWizardPrefill } from '@/api/StoreApi';
import { BRAND_SPECIALIZATION_OPTIONS, normalizeBrandSpecializations, restoreBrandSpecializations } from '@/data/brandTags';
import { saveStoreProgressLocally } from '@/utils/storeSetup';
import wizardSource from './StoreCreationWizard.tsx?raw';

vi.mock('react-redux', () => ({ useSelector: () => undefined }));
vi.mock('@/api/StoreApi', () => ({
  getStoreStatus: vi.fn().mockResolvedValue({ isSetupComplete: false }),
  getStoreWizardPrefill: vi.fn().mockResolvedValue({ brand: { description: 'Fixture brand.' } }),
  updateStoreProfile: vi.fn(),
}));

beforeEach(() => localStorage.clear());

describe('Store Essentials niche restoration', () => {
  it('normalizes every option and legacy labels including compact ReadyToWear', () => {
    for (const option of BRAND_SPECIALIZATION_OPTIONS) {
      expect(normalizeBrandSpecializations([option.value])).toEqual([option.value]);
      expect(normalizeBrandSpecializations([option.label, '#' + option.label.toUpperCase()])).toEqual([option.value]);
      expect(normalizeBrandSpecializations([option.value.replaceAll('-', '')])).toEqual([option.value]);
    }
    expect(normalizeBrandSpecializations(['ReadyToWear', 'Traditional/Cultural wear', 'unrecognized'])).toEqual(['ready-to-wear', 'traditional-cultural-wear']);
    expect(normalizeBrandSpecializations(BRAND_SPECIALIZATION_OPTIONS.map(x => x.value))).toHaveLength(5);
  });

  it('recovers the fifth from an old four-category snapshot only when the saved tags extend it', () => {
    const five = ['bespoke-made-to-measure', 'couture', 'ready-to-wear', 'bridal', 'traditional-cultural-wear'];
    expect(restoreBrandSpecializations(five.slice(0, 4), five)).toEqual(five);
    expect(restoreBrandSpecializations([], five)).toEqual([]);
    expect(restoreBrandSpecializations(five.slice(1), five)).toEqual(five.slice(1));
    expect(restoreBrandSpecializations(undefined, undefined)).toEqual([]);
    expect(wizardSource).toContain('normalizeBrandSpecializations(data.categories)');
    expect(wizardSource).not.toContain('MAX_STORE_CATEGORIES = 4');
  });

  it('does not preselect fresh account profile tags without completed Store Essentials', async () => {
    vi.mocked(getStoreWizardPrefill).mockResolvedValueOnce({
      brand: { description: 'Fixture brand.', tags: ['ReadyToWear'] },
      flags: { essentialsComplete: false },
    } as Awaited<ReturnType<typeof getStoreWizardPrefill>>);
    render(<MemoryRouter><StoreEssentials /></MemoryRouter>);
    const niche = await screen.findByRole('button', { name: 'Ready-to-wear' });
    expect(niche).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('hydrates five persisted niches on a cold completed account', async () => {
    const five = ['Bespoke / Made-to-measure', 'Couture', 'ReadyToWear', 'Bridal', 'Traditional/Cultural wear'];
    vi.mocked(getStoreWizardPrefill).mockResolvedValueOnce({
      brand: { description: 'Fixture brand.', tags: five },
      flags: { essentialsComplete: true },
    } as Awaited<ReturnType<typeof getStoreWizardPrefill>>);
    render(<MemoryRouter><StoreEssentials /></MemoryRouter>);
    const niche = await screen.findByRole('button', { name: 'Traditional / Cultural wear' });
    expect(niche).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(5);
  });

  it('reopens all five from the wizard draft without inventing a selection', async () => {
    const five = ['bespoke-made-to-measure', 'couture', 'ready-to-wear', 'bridal', 'traditional-cultural-wear'];
    saveStoreProgressLocally({ categories: five.slice(0, 4), tags: five, description: 'Saved setup description' });
    render(<MemoryRouter><StoreEssentials /></MemoryRouter>);
    const niche = await screen.findByRole('button', { name: 'Traditional / Cultural wear' });
    expect(niche).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(5);
    expect(screen.getByRole('region', { name: 'Selected tag preview' })).toHaveTextContent('Traditional / Cultural wear');
  });
});

describe('Store Essentials tag layout', () => {
  it('changes a long tag’s paint only, keeping the preview in one scrollable row', async () => {
    render(<MemoryRouter><StoreEssentials /></MemoryRouter>);
    const tile = await screen.findByRole('button', { name: 'Bespoke / Made-to-measure' });
    const preview = screen.getByRole('region', { name: 'Selected tag preview' });
    const expectStableTile = () => {
      expect(tile).toHaveClass('border', 'min-w-0', 'px-4', 'py-3.5', 'transition-colors');
      expect(tile.className).not.toMatch(/scale|translate|transition-all/);
    };
    expectStableTile();
    expect(preview).toHaveClass('h-8', 'overflow-x-auto', 'whitespace-nowrap');
    expect(tile).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(tile);
    expectStableTile();
    expect(tile).toHaveAttribute('aria-pressed', 'true');
    expect(tile).toHaveClass('bg-black/10', 'dark:bg-white/15', 'shadow-none');
    expect(tile.className).not.toMatch(/purple|pink|gradient|text-white/);
    expect(preview).toHaveAttribute('tabindex', '0');
    expect(preview).toHaveTextContent('Bespoke / Made-to-measure');
    expect(preview).toHaveClass('h-8', 'overflow-x-auto', 'whitespace-nowrap');

    fireEvent.click(tile);
    expectStableTile();
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    expect(preview).not.toHaveAttribute('tabindex');
    expect(preview).toHaveTextContent('Select niches above to preview tags');
  });
});
