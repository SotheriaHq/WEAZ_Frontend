import type { CSSProperties } from 'react';

const STANDARD_VARIANT_COLOR_HEX_MAP: Record<string, string> = {
  Black: '#000000',
  White: '#FFFFFF',
  Navy: '#1E3A5F',
  Indigo: '#4F46E5',
  Red: '#DC2626',
  Green: '#16A34A',
  Yellow: '#EAB308',
  Purple: '#9333EA',
  Orange: '#EA580C',
  Blue: '#2563EB',
  Pink: '#EC4899',
  Brown: '#92400E',
  Gray: '#6B7280',
  Burgundy: '#800020',
  Teal: '#14B8A6',
  Gold: '#D4AF37',
  Ivory: '#FFFFF0',
  Cream: '#FFFDD0',
  Beige: '#F5F5DC',
  Grey: '#6B7280',
  Silver: '#C0C0C0',
  Charcoal: '#36454F',
  Maroon: '#800000',
  Olive: '#808000',
  Khaki: '#C3B091',
  Tan: '#D2B48C',
  Coral: '#FF7F50',
  Peach: '#FFE5B4',
  Lavender: '#E6E6FA',
  Turquoise: '#40E0D0',
  Magenta: '#FF00FF',
  'Black/Gold': 'linear-gradient(135deg, #000000 50%, #D4AF37 50%)',
  Multi: 'linear-gradient(135deg, #EC4899, #8B5CF6, #3B82F6, #10B981)',
};

const normalizeLookupKey = (value: string) => value.trim().toLowerCase();

const STANDARD_VARIANT_COLORS = new Map(
  Object.entries(STANDARD_VARIANT_COLOR_HEX_MAP).map(([name, value]) => [
    normalizeLookupKey(name),
    value,
  ]),
);

const COMPOUND_COLOR_SEPARATOR = /\s*[&/+,]\s*|\s+and\s+/i;

const NEUTRAL_SWATCH_BACKGROUND =
  'repeating-linear-gradient(45deg, #6B7280 0 4px, #9CA3AF 4px 8px)';

const resolveCompoundColor = (label: string): string | null => {
  const names = label
    .split(COMPOUND_COLOR_SEPARATOR)
    .map((name) => normalizeLookupKey(name).replace(/^and\s+/, ''))
    .filter(Boolean);
  if (names.length < 2) return null;

  const hexes: string[] = [];
  for (const name of names) {
    const value = STANDARD_VARIANT_COLORS.get(name);
    if (!value?.startsWith('#')) return null;
    hexes.push(value);
  }

  const position = (index: number) => Number(((index / hexes.length) * 100).toFixed(2));
  const stops = hexes.map((hex, index) => `${hex} ${position(index)}% ${position(index + 1)}%`);
  return `linear-gradient(135deg, ${stops.join(', ')})`;
};

export type VariantColorPresentation = {
  label: string;
  swatchStyle: CSSProperties;
  toneLabel: string;
  hasImage: boolean;
};

export const resolveVariantColorPresentation = (
  color: string,
  options?: {
    colorImages?: Record<string, string> | null;
    colorHexCodes?: Record<string, string> | null;
  },
): VariantColorPresentation => {
  const label = String(color ?? '').trim() || 'Variant color';
  const normalized = normalizeLookupKey(label);

  const imageEntry = options?.colorImages
    ? Object.entries(options.colorImages).find(
        ([key]) => normalizeLookupKey(key) === normalized,
      )
    : null;
  if (imageEntry?.[1]) {
    return {
      label,
      swatchStyle: {
        backgroundImage: `url(${imageEntry[1]})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      },
      toneLabel: 'Fabric image',
      hasImage: true,
    };
  }

  const hexEntry = options?.colorHexCodes
    ? Object.entries(options.colorHexCodes).find(
        ([key]) => normalizeLookupKey(key) === normalized,
      )
    : null;
  const paletteValue =
    hexEntry?.[1] || STANDARD_VARIANT_COLORS.get(normalized) || resolveCompoundColor(label);

  if (paletteValue) {
    return {
      label,
      swatchStyle: paletteValue.includes('gradient')
        ? { background: paletteValue }
        : { backgroundColor: paletteValue },
      toneLabel: 'Variant color',
      hasImage: false,
    };
  }

  return {
    label,
    swatchStyle: { background: NEUTRAL_SWATCH_BACKGROUND },
    toneLabel: 'Descriptive color',
    hasImage: false,
  };
};