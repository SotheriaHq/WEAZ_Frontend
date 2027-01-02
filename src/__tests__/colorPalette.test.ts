import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import defaultColors from 'tailwindcss/colors';
// @ts-expect-error -- tailwind.config.js is plain JavaScript with no type declarations
import tailwindConfig from '../../tailwind.config.js';
import { brandPrimitives } from '../design-system/primitives';

const paletteCss = readFileSync(resolve(process.cwd(), 'src/styles/color-palette.css'), 'utf8');
const indexCss = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

const paletteVars = new Map(
  [...paletteCss.matchAll(/--(palette-[\w-]+):\s*([\d ]+);/g)].map((m) => [m[1], m[2]]),
);

const channels = (hex: string) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(' ');
};

const STANDARD = [
  'slate', 'gray', 'zinc', 'neutral', 'stone', 'red', 'orange', 'amber', 'yellow', 'lime',
  'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia',
  'pink', 'rose',
] as const;

describe('central colour palette', () => {
  it('keeps every standard shade equal to the Tailwind default it replaces', () => {
    for (const name of STANDARD) {
      for (const [shade, hex] of Object.entries(defaultColors[name] as Record<string, string>)) {
        expect(paletteVars.get(`palette-${name}-${shade}`), `${name}-${shade}`).toBe(channels(hex));
      }
    }
    expect(paletteVars.get('palette-white')).toBe('255 255 255');
    expect(paletteVars.get('palette-black')).toBe('0 0 0');
  });

  it('keeps the lagoon palette in step with the design-system primitives', () => {
    for (const [shade, hex] of Object.entries(brandPrimitives.lagoon)) {
      expect(paletteVars.get(`palette-lagoon-${shade}`), `lagoon-${shade}`).toBe(channels(hex));
    }
  });

  it('resolves every Tailwind palette colour through a palette variable', () => {
    const colors = (tailwindConfig as { theme: { colors: Record<string, unknown> } }).theme.colors;
    for (const name of [...STANDARD, 'lagoon']) {
      const shades = colors[name] as Record<string, string>;
      for (const [shade, value] of Object.entries(shades)) {
        expect(value).toBe(`rgb(var(--palette-${name}-${shade}) / <alpha-value>)`);
        expect(paletteVars.has(`palette-${name}-${shade}`), `${name}-${shade}`).toBe(true);
      }
    }
  });

  it('defines the calm role tokens in both the light and dark theme blocks', () => {
    const roles = ['--aru-calm:', '--aru-calm-tint:', '--aru-link:', '--aru-selected-bg:', '--aru-focus:'];
    const lightBlock = indexCss.slice(indexCss.indexOf(':root {'), indexCss.indexOf('  .dark {'));
    const darkStart = indexCss.indexOf('  .dark {');
    const darkBlock = indexCss.slice(darkStart, indexCss.indexOf('\n  }', darkStart));
    for (const role of roles) {
      expect(lightBlock, role).toContain(role);
      expect(darkBlock, role).toContain(role);
    }
  });
});

describe('neutral non-price selected controls',()=>{
  it('uses neutral selected Admin queue tab border and ink without changing keyboard focus',()=>{
    const selected=indexCss.match(/\.queue-tab\[aria-selected="true"\]\s*\{([^}]+)\}/)?.[1];
    expect(selected).toContain('border-color: var(--text-primary)');
    expect(selected).toContain('color: var(--text-primary)');
    expect(selected).not.toMatch(/purple|violet/);
    const base=indexCss.match(/\.queue-tab\s*\{([^}]+)\}/)?.[1];
    expect(base).toContain('focus-visible:outline-2');
  });
  it('makes active messaging conversation neutral without altering unread semantics',()=>{
    const source=readFileSync(resolve(process.cwd(),'src/pages/messages/MessagingManagementPage.tsx'),'utf8');
    expect(source).toContain("'bg-[color:var(--surface-secondary)] font-semibold text-theme'");
    expect(source).toContain("isActive ? 'font-semibold text-theme' : item.hasUnread");
    expect(source).toContain("item.hasUnread && !isActive");
    expect(source).toContain("'font-bold text-purple-600 dark:text-purple-300'");
    expect(source).not.toContain('from-purple-500/18 via-purple-500/10');
  });
});
