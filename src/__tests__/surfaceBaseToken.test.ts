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

describe('admin monetary text role', () => {
  const role = 'money font-bold text-[color:var(--wiez-action-brand)]';
  const countAmountNodes = (file: string) => {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8');
    const allAmounts = source.match(/\{formatCurrency\(/g) ?? [];
    const scopedAmounts = source.match(/className="[^"]*money font-bold text-\[color:var\(--wiez-action-brand\)\][^"]*"\s*>\s*\{formatCurrency\(/g) ?? [];
    expect(scopedAmounts).toHaveLength(allAmounts.length);
    expect(scopedAmounts.every(amount => amount.includes(role))).toBe(true);
    return allAmounts.length;
  };
  it('keeps commission examples and selected-order settlement amounts in the canonical role', () => {
    expect(countAmountNodes('src/pages/admin/AdminOrdersPage.tsx')).toBe(15);
  });
  it('keeps both desktop table and responsive product card amounts in the canonical role', () => {
    expect(countAmountNodes('src/pages/admin/AdminProductsPage.tsx')).toBe(2);
  });
});
