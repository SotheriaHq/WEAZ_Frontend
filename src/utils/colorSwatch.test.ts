import { describe, expect, it } from 'vitest';
import { NEUTRAL_SWATCH, needsDarkMark, resolveColorSwatch } from './colorSwatch';

describe('resolveColorSwatch', () => {
  it('gives the store demo colours distinct fills instead of one grey', () => {
    const fills = ['Indigo and Ivory', 'Navy Silver', 'Petroleum Teal'].map((name) => resolveColorSwatch(name));
    expect(new Set(fills).size).toBe(3);
    expect(fills).not.toContain(NEUTRAL_SWATCH);
    expect(fills[0]).toBe('linear-gradient(135deg, #4F46E5 50%, #FFFFF0 50%)');
  });

  it("prefers the brand's own hex for that colour", () => {
    expect(resolveColorSwatch('Navy Silver', { 'Navy Silver': '#223344' })).toBe('#223344');
    expect(resolveColorSwatch('Navy Silver', { 'Navy Silver': 'not-a-hex' })).toContain('linear-gradient');
  });

  it('falls back to neutral only for an unknown name', () => {
    expect(resolveColorSwatch('Black')).toBe('#000000');
    expect(resolveColorSwatch('Sunset Dream')).toBe(NEUTRAL_SWATCH);
  });

  it('picks a dark check mark on light fills', () => {
    expect(needsDarkMark('#FFFFF0')).toBe(true);
    expect(needsDarkMark('#1E3A5F')).toBe(false);
  });
});
