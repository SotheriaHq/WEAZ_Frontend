/**
 * Resolve the swatch fill for a product colour name.
 *
 * Brands name colours freely ("Indigo and Ivory", "Navy Silver"), so an exact
 * lookup misses most of them and every chip fell back to the same grey. Order:
 * the brand's own hex for that colour, an exact palette name, then the colour
 * words inside the name (two words give a split swatch). Only an unknown name
 * falls back to neutral grey, and the chip shows the name beside it anyway.
 */
import { COLOR_PALETTE, NEUTRAL_SWATCH } from '@/design-system/garmentColorPalette';

export { COLOR_PALETTE, NEUTRAL_SWATCH };

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function resolveColorSwatch(
  name: string,
  brandHexCodes?: Record<string, string> | null,
): string {
  const own = brandHexCodes?.[name];
  if (typeof own === 'string' && HEX.test(own.trim())) return own.trim();
  const normalized = name.trim().toLowerCase();
  if (COLOR_PALETTE[normalized]) return COLOR_PALETTE[normalized];
  const words = normalized.split(/[^a-z]+/).filter((word) => COLOR_PALETTE[word]);
  const unique = Array.from(new Set(words.map((word) => COLOR_PALETTE[word])));
  if (unique.length >= 2) return `linear-gradient(135deg, ${unique[0]} 50%, ${unique[1]} 50%)`;
  if (unique.length === 1) return unique[0];
  return NEUTRAL_SWATCH;
}

/** True when a dark check mark reads better than a white one on this fill. */
export function needsDarkMark(fill: string): boolean {
  const hex = fill.match(/#([0-9a-f]{6})/i)?.[1];
  if (!hex) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 186;
}
