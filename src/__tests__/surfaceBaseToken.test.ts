import { describe, expect, it } from 'vitest';
import css from '../index.css?raw';
import stageCss from '../components/runway/desktopRunwayStage.css?raw';

describe('panel surface token', () => {
  it('defines --surface-base in light and dark themes, so panels that use it are opaque', () => {
    expect(css.match(/--surface-base:\s*var\(--surface-primary\);/g)).toHaveLength(2);
  });

  it('keeps the Runway tour card on that opaque surface', () => {
    expect(stageCss).toMatch(/\.desktop-runway-guide \{[^}]*background:var\(--surface-base\)/);
  });
});
