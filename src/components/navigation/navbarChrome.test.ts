import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import navbar from '../Navbar.tsx?raw';
import studioScaffold from '../studio/StudioScaffold.tsx?raw';

import {
  IMMERSIVE_NAV_HEIGHT_PX,
  RUNWAY_CHIPS_HEIGHT_PX,
  RUNWAY_CHROME_HEIGHT_PX,
  RUNWAY_STAGE_CHROME_HEIGHT_PX,
  isRunwayStagePath,
} from './navbarChrome';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('isRunwayStagePath', () => {
  it.each(['/', '/runway'])('claims %s', (pathname) => {
    expect(isRunwayStagePath(pathname)).toBe(true);
  });

  it.each(['/market', '/profile', '/runway/123', '/runways', '/studio'])(
    'leaves %s alone',
    (pathname) => {
      expect(isRunwayStagePath(pathname)).toBe(false);
    },
  );
});

describe('stage chrome', () => {
  it('costs only the chip row', () => {
    expect(RUNWAY_STAGE_CHROME_HEIGHT_PX).toBe(RUNWAY_CHIPS_HEIGHT_PX);
  });

  it('reclaims the whole bar from the old layout', () => {
    expect(RUNWAY_CHROME_HEIGHT_PX - RUNWAY_STAGE_CHROME_HEIGHT_PX).toBe(
      IMMERSIVE_NAV_HEIGHT_PX,
    );
  });

  it('gives a phone viewport back a meaningful share of its height', () => {
    const PHONE_VIEWPORT_PX = 640;
    const reclaimedShare =
      (RUNWAY_CHROME_HEIGHT_PX - RUNWAY_STAGE_CHROME_HEIGHT_PX) / PHONE_VIEWPORT_PX;
    expect(reclaimedShare).toBeGreaterThan(0.09);
  });
});


describe('Studio navbar surface', () => {
  it('uses the same themed page surface when scrolled, including dark and fallback styles', () => {
    const scoped = css.match(/nav\.wiez-nav-surface\.wiez-studio-nav-surface\s*\{([^}]+)\}/)?.[1];
    expect(studioScaffold).toContain('bg-[color:var(--surface-primary)]');
    expect(scoped).toContain('background-color: var(--surface-primary) !important;');
    expect(scoped).toContain('background-image: none !important;');
    expect(scoped).not.toMatch(/(backdrop-filter|position|height|padding|outline)/);
  });

  it('keeps the public scroll, top and immersive branches unchanged', () => {
    expect(navbar).toContain("isStudioProfileMenu ? ' wiez-studio-nav-surface' : ''");
    expect(navbar).toContain("'wiez-nav-surface-top'");
    expect(navbar).toContain("'border-b-0 bg-transparent'");
    expect(css).toContain('background-color: var(--wiez-lg-nav-bg);');
    expect(css).toContain('backdrop-filter: blur(var(--wiez-lg-blur-regular))');
  });
});
