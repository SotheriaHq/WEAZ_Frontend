import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import AruIcon, { AruIconGlyph } from '@/components/icons/AruIcon';
import { ARU_ICON_ALIASES, ARU_ICON_DEFINITIONS, ARU_ICON_LIST } from '@/components/icons/aruIconRegistry';
import { runwayIconDef } from '@/components/icons/definitions/runway';
import { marketIconDef } from '@/components/icons/definitions/market';
import { asoOkeIconDef } from '@/components/icons/definitions/aso-oke';

describe('ARU Universal 40-Icon Canonical Architecture', () => {
  it('registers all 40 canonical symbols without duplicate IDs or keys and wires semantic reuse aliases', () => {
    expect(ARU_ICON_LIST).toHaveLength(40);
    const names = ARU_ICON_LIST.map((icon) => icon.name);
    expect(new Set(names).size).toBe(40);

    for (const required of [
      'runway',
      'market',
      'bag',
      'charts',
      'inbox',
      'me',
      'search',
      'menu',
      'sort-filter',
      'more-options',
      'settings',
      'dashboard',
      'orders',
      'customers-staff',
      'reviews',
      'analytics',
      'finance',
      'subscriptions',
      'released-funds',
      'held-funds',
      'reserved-funds',
      'bank-payout',
      'incoming-credits',
      'frozen-funds',
      'calendar',
      'business-identity',
      'protection',
      'location',
      'comments-chat',
      'custom-made',
      'threads',
      'clip',
      'verification-seal',
      'store-open',
      'store-closed',
      'store-limited',
      'creative-free',
      'aso-oke',
      'aru',
      'igwe',
    ]) {
      expect(ARU_ICON_DEFINITIONS).toHaveProperty(required);
    }

    expect(ARU_ICON_ALIASES['studio-store']).toBe(ARU_ICON_DEFINITIONS.market);
    expect(ARU_ICON_ALIASES['bag-it']).toBe(ARU_ICON_DEFINITIONS.bag);
    expect(ARU_ICON_ALIASES.staff).toBe(ARU_ICON_DEFINITIONS['customers-staff']);
    expect(ARU_ICON_ALIASES['studio-messages']).toBe(ARU_ICON_DEFINITIONS['comments-chat']);
    expect(ARU_ICON_ALIASES['partial-release']).toBe(ARU_ICON_DEFINITIONS['custom-made']);
  });

  it('renders distinct active vs neutral SVG output in both light and dark modes across all 40 icons', () => {
    for (const def of ARU_ICON_LIST) {
      const neutralLight = render(<AruIconGlyph def={def} size={20} active={false} theme="light" />);
      const activeLight = render(<AruIconGlyph def={def} size={20} active theme="light" />);
      const neutralDark = render(<AruIconGlyph def={def} size={20} active={false} theme="dark" />);
      const activeDark = render(<AruIconGlyph def={def} size={20} active theme="dark" />);

      expect(neutralLight.container.innerHTML).not.toBe(activeLight.container.innerHTML);
      expect(neutralDark.container.innerHTML).not.toBe(activeDark.container.innerHTML);

      neutralLight.unmount();
      activeLight.unmount();
      neutralDark.unmount();
      activeDark.unmount();
    }
  });

  it('draws the whole verification seal gray when inactive and in full color when active', () => {
    const grays = ['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#334155'];
    for (const theme of ['light', 'dark'] as const) {
      const stopsOf = (active: boolean) => {
        const { container, unmount } = render(
          <AruIcon name="verification-seal" size={24} active={active} theme={theme} />,
        );
        const stops = Array.from(container.querySelectorAll('stop')).map((stop) =>
          stop.getAttribute('stop-color'),
        );
        unmount();
        return stops;
      };

      expect(stopsOf(false).length).toBeGreaterThan(0);
      expect(stopsOf(false).filter((color) => !grays.includes(color ?? ''))).toEqual([]);
      expect(stopsOf(true)).toEqual(expect.arrayContaining(['#4e11b8', '#d4af37', '#3b82f6']));
    }
  });

  it('isolates SVG gradient and clipPath IDs per instance and enforces accessible semantics', () => {
    const { container } = render(
      <div>
        <AruIconGlyph def={runwayIconDef} size={20} active={false} theme="light" />
        <AruIconGlyph def={marketIconDef} size={20} active theme="dark" label="Market storefront" />
        <AruIconGlyph def={asoOkeIconDef} size={20} active theme="dark" />
        <AruIconGlyph def={asoOkeIconDef} size={20} active={false} theme="light" />
        <AruIcon name="studio-store" size={18} active={false} theme="light" />
      </div>,
    );

    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(5);
    expect(svgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(svgs[1]).toHaveAttribute('role', 'img');
    expect(svgs[1]).toHaveAttribute('aria-label', 'Market storefront');
    expect(svgs[1].querySelector('title')?.textContent).toBe('Market storefront');

    const gradIds = Array.from(container.querySelectorAll('linearGradient')).map((g) => g.getAttribute('id'));
    expect(new Set(gradIds).size).toBe(gradIds.length);
    const clipIds = Array.from(container.querySelectorAll('clipPath')).map((c) => c.getAttribute('id'));
    expect(clipIds).toHaveLength(2);
    expect(new Set(clipIds).size).toBe(2);
  });
});
