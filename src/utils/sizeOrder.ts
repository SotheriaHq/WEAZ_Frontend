import { normalizeProductVariantSize } from '@/pages/studio/products/productVariantSize';

const NUMERIC_SIZE_PATTERN = /^\d+(?:\.\d+)?$/;
const APPAREL_SIZE_PATTERN = /^(?:(\d+)X|(X*))([SL])$/;

const getApparelRank = (value: string): number | null => {
  const compact = value.toUpperCase().replace(/[\s-]+/g, '');
  const label = normalizeProductVariantSize(value) ?? compact;
  if (label === 'M') return 0;
  const match = APPAREL_SIZE_PATTERN.exec(label);
  if (!match) return null;
  const extra = match[1] ? Number(match[1]) : match[2].length;
  return match[3] === 'S' ? -(extra + 1) : extra + 1;
};

const getSizeSortKey = (value: string): { group: number; rank: number } => {
  const trimmed = value.trim();
  const apparelRank = getApparelRank(trimmed);
  if (apparelRank !== null) return { group: 0, rank: apparelRank };
  if (NUMERIC_SIZE_PATTERN.test(trimmed)) return { group: 1, rank: Number(trimmed) };
  return { group: 2, rank: 0 };
};

export const sortSizesForDisplay = (sizes: readonly string[]): string[] =>
  sizes
    .map((size) => ({ size, ...getSizeSortKey(size) }))
    .sort((left, right) => left.group - right.group || left.rank - right.rank)
    .map(({ size }) => size);
