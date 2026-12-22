export interface BrandTagOption {
  label: string;
  value: string;
}

export const BRAND_TAG_SELECTION_LIMIT = 7;

export const BRAND_SPECIALIZATION_LIMIT = 5;

const makeOption = (label: string): BrandTagOption => ({
  label,
  value: label,
});

export const BRAND_TAG_OPTIONS: BrandTagOption[] = [
  'Ankara',
  'Atelier',
  'Bridal',
  'Casual',
  'Couture',
  'Ethical',
  'Eveningwear',
  'Handmade',
  'Heritage',
  'Jewelry',
  'Kidswear',
  'Luxury',
  'Menswear',
  'Minimalist',
  'PlusSize',
  'ReadyToWear',
  'Resort',
  'Streetwear',
  'Sustainable',
  'Womenswear',
].map(makeOption);

export const BRAND_SPECIALIZATION_OPTIONS: BrandTagOption[] = [
  { value: 'womenswear', label: 'Womenswear' },
  { value: 'menswear', label: 'Menswear' },
  { value: 'unisex', label: 'Unisex' },
  { value: 'kidswear', label: 'Kidswear' },
  { value: 'bespoke-made-to-measure', label: 'Bespoke / Made-to-measure' },
  { value: 'couture', label: 'Couture' },
  { value: 'ready-to-wear', label: 'Ready-to-wear' },
  { value: 'bridal', label: 'Bridal' },
  { value: 'traditional-cultural-wear', label: 'Traditional / Cultural wear' },
  { value: 'streetwear', label: 'Streetwear' },
  { value: 'corporate-formalwear', label: 'Corporate / Formalwear' },
  { value: 'modest-fashion', label: 'Modest fashion' },
];

const nicheKey = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
const specializationByKey = new Map(BRAND_SPECIALIZATION_OPTIONS.flatMap(({ value, label }) => [
  [nicheKey(value), value] as const,
  [nicheKey(label), value] as const,
]));

export function normalizeBrandSpecializations(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const selected: string[] = [];
  for (const entry of values) {
    if (typeof entry !== 'string') continue;
    const canonical = specializationByKey.get(nicheKey(entry));
    if (canonical && !selected.includes(canonical)) selected.push(canonical);
    if (selected.length === BRAND_SPECIALIZATION_LIMIT) break;
  }
  return selected;
}

export function restoreBrandSpecializations(categories: unknown, tags: unknown, fallback: unknown = []): string[] {
  if (!Array.isArray(categories)) return normalizeBrandSpecializations(Array.isArray(tags) ? tags : fallback);
  const selected = normalizeBrandSpecializations(categories);
  const savedTags = normalizeBrandSpecializations(tags);
  if (selected.length === BRAND_SPECIALIZATION_LIMIT - 1 &&
      savedTags.length === BRAND_SPECIALIZATION_LIMIT &&
      selected.every((value, index) => savedTags[index] === value)) return savedTags;
  return selected;
}
