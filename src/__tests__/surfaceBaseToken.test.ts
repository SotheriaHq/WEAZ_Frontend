import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// CSS ?raw imports come back empty under the test CSS pipeline, so read the files.
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const stageCss = readFileSync(resolve(process.cwd(), 'src/components/runway/desktopRunwayStage.css'), 'utf8');

describe('panel surface token', () => {
  it('defines --surface-base in light and dark themes, so panels that use it are opaque', () => {
    expect(css.match(/--surface-base:\s*var\(--surface-primary\);/g)).toHaveLength(2);
  });

  it('keeps the Runway tour card on that opaque surface', () => {
    expect(stageCss).toMatch(/\.desktop-runway-guide \{[^}]*background:var\(--surface-base\)/);
  });
});
