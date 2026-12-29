
export type MarketAudience = 'MEN' | 'WOMEN' | 'UNISEX';
export type MarketFulfilment = 'READY_TO_WEAR' | 'MADE_TO_ORDER';

export const MARKET_SORTS = [
  'newest',
  'popular',
  'trending',
  'price_asc',
  'price_desc',
  'best_selling',
  'most_saved',
] as const;
export type MarketSort = (typeof MARKET_SORTS)[number];

const MARKET_PAGE_SORTS: readonly MarketSort[] = ['newest', 'price_asc', 'price_desc'];

/** The Market page refuses any other sort, so it is only told about these. */
export const marketPageSort = (sort: MarketSort | null | undefined): MarketSort | null =>
  sort && MARKET_PAGE_SORTS.includes(sort) ? sort : null;


export type MarketListFilterKey = 'audience' | 'category' | 'type' | 'brand' | 'tag' | 'color' | 'size';

export interface MarketFilters {
  readonly audience: readonly MarketAudience[];
  readonly category: readonly string[];
  readonly type: readonly string[];
  readonly brand: readonly string[];
  readonly tag: readonly string[];
  readonly color: readonly string[];
  readonly size: readonly string[];
  readonly dimensions: Readonly<Record<string, readonly string[]>>;
  readonly priceMin: number | null;
  readonly priceMax: number | null;
  readonly onSale: boolean;
  readonly inStockOnly: boolean;
  readonly fulfilment: MarketFulfilment | null;
}

export interface MarketUrlState {
  readonly filters: MarketFilters;
  readonly sort: MarketSort | null;
}

export const MARKET_FILTER_LIMITS = {
  valuesPerKey: 8,
  valuesTotal: 24,
  tokenCharacters: 120,
  priceMax: 99_999_999.99,
} as const;

export const MARKET_LIST_FILTER_KEYS: readonly MarketListFilterKey[] = [
  'audience',
  'category',
  'type',
  'brand',
  'tag',
  'color',
  'size',
];

const SCALAR_KEYS = ['price.min', 'price.max', 'onSale', 'inStockOnly', 'fulfilment'] as const;
const AUDIENCES: readonly MarketAudience[] = ['MEN', 'WOMEN', 'UNISEX'];
const FULFILMENTS: readonly MarketFulfilment[] = ['READY_TO_WEAR', 'MADE_TO_ORDER'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TAG = /^[a-z0-9._-]{2,24}$/;
const MONEY = /^-?\d{1,8}(?:\.\d{1,2})?$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f�]/u;

export const EMPTY_MARKET_FILTERS: MarketFilters = Object.freeze({
  audience: [],
  category: [],
  type: [],
  brand: [],
  tag: [],
  color: [],
  size: [],
  dimensions: {},
  priceMin: null,
  priceMax: null,
  onSale: false,
  inStockOnly: false,
  fulfilment: null,
});

const cleanToken = (raw: string): string | null => {
  if (CONTROL.test(raw)) return null;
  const value = raw.normalize('NFKC').trim();
  if (!value || [...value].length > MARKET_FILTER_LIMITS.tokenCharacters) return null;
  return value;
};

const normalizeListValue = (key: MarketListFilterKey | 'dimension', raw: string): string | null => {
  const value = cleanToken(raw);
  if (value === null) return null;
  switch (key) {
    case 'audience': {
      const audience = value.toUpperCase();
      return (AUDIENCES as readonly string[]).includes(audience) ? audience : null;
    }
    case 'category':
    case 'type':
    case 'brand': {
      const id = value.toLowerCase();
      return UUID.test(id) ? id : null;
    }
    case 'tag': {
      const tag = value.replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-');
      return TAG.test(tag) ? tag : null;
    }
    case 'dimension': {
      const slug = value.toLowerCase();
      return SLUG.test(slug) ? slug : null;
    }
    case 'color':
      return /^[\x20-\x7e]+$/.test(value) ? value.toLowerCase() : value;
    default:
      return value;
  }
};

const parseMoney = (raw: string | null): number | null => {
  if (raw === null) return null;
  const value = raw.trim();
  if (!MONEY.test(value)) return null;
  const parsed = Number(value);
  const amount = parsed === 0 ? 0 : parsed;
  return Number.isFinite(amount) && amount >= 0 && amount <= MARKET_FILTER_LIMITS.priceMax
    ? amount
    : null;
};

const parseToggle = (raw: string | null): boolean => raw === '1' || raw === 'true';

const readListParam = (params: URLSearchParams, key: string): string[] => {
  const bracket = params.getAll(`${key}[]`);
  if (bracket.length > 0) return bracket;
  const csv = params.getAll(key);
  return csv.length > 0 ? csv[0].split(',') : [];
};

const sortedUnique = (values: readonly string[]): string[] =>
  [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export function parseMarketUrlState(params: URLSearchParams): MarketUrlState & { dropped: boolean } {
  let dropped = false;
  let total = 0;
  const take = (key: MarketListFilterKey | 'dimension', raws: string[]): string[] => {
    const accepted: string[] = [];
    for (const raw of raws) {
      const value = normalizeListValue(key, raw);
      if (value === null) {
        dropped = true;
        continue;
      }
      if (accepted.includes(value)) continue;
      if (accepted.length >= MARKET_FILTER_LIMITS.valuesPerKey || total >= MARKET_FILTER_LIMITS.valuesTotal) {
        dropped = true;
        continue;
      }
      accepted.push(value);
      total += 1;
    }
    return sortedUnique(accepted);
  };

  const lists = {} as Record<MarketListFilterKey, string[]>;
  for (const key of MARKET_LIST_FILTER_KEYS) lists[key] = take(key, readListParam(params, key));

  const dimensionNames = sortedUnique(
    [...params.keys()]
      .filter((key) => key.startsWith('dim.'))
      .map((key) => key.replace(/\[\]$/, '').slice(4)),
  );
  const dimensions: Record<string, readonly string[]> = {};
  for (const name of dimensionNames) {
    if (!SLUG.test(name)) {
      dropped = true;
      continue;
    }
    const values = take('dimension', readListParam(params, `dim.${name}`));
    if (values.length > 0) dimensions[name] = values;
  }

  const rawMin = params.get('price.min');
  const rawMax = params.get('price.max');
  let priceMin = parseMoney(rawMin);
  let priceMax = parseMoney(rawMax);
  if ((rawMin !== null && priceMin === null) || (rawMax !== null && priceMax === null)) dropped = true;
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
    priceMin = null;
    priceMax = null;
    dropped = true;
  }

  const rawFulfilment = params.get('fulfilment');
  const fulfilmentValue = rawFulfilment?.trim().toUpperCase() ?? null;
  let fulfilment = fulfilmentValue && (FULFILMENTS as readonly string[]).includes(fulfilmentValue)
    ? (fulfilmentValue as MarketFulfilment)
    : null;
  if (rawFulfilment !== null && fulfilment === null && fulfilmentValue !== 'ANY') dropped = true;

  let onSale = parseToggle(params.get('onSale'));
  let inStockOnly = parseToggle(params.get('inStockOnly'));
  const fits = (present: boolean): boolean => {
    if (!present) return false;
    if (total >= MARKET_FILTER_LIMITS.valuesTotal) {
      dropped = true;
      return false;
    }
    total += 1;
    return true;
  };
  if (!fits(priceMin !== null)) priceMin = null;
  if (!fits(priceMax !== null)) priceMax = null;
  onSale = fits(onSale);
  inStockOnly = fits(inStockOnly);
  if (!fits(fulfilment !== null)) fulfilment = null;

  const rawSort = params.get('sort');
  const sort = rawSort && (MARKET_SORTS as readonly string[]).includes(rawSort) ? (rawSort as MarketSort) : null;
  if (rawSort !== null && sort === null) dropped = true;

  const filters: MarketFilters = {
    audience: lists.audience as MarketAudience[],
    category: lists.category,
    type: lists.type,
    brand: lists.brand,
    tag: lists.tag,
    color: lists.color,
    size: lists.size,
    dimensions,
    priceMin,
    priceMax,
    onSale,
    inStockOnly,
    fulfilment,
  };
  return { filters, sort, dropped };
}

const appendList = (params: URLSearchParams, key: string, values: readonly string[]) => {
  if (values.length === 0) return;
  if (values.some((value) => value.includes(','))) {
    for (const value of values) params.append(`${key}[]`, value);
  } else {
    params.set(key, values.join(','));
  }
};

const formatMoney = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2);

export function marketFiltersToParams(filters: MarketFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of MARKET_LIST_FILTER_KEYS) appendList(params, key, sortedUnique(filters[key]));
  for (const name of Object.keys(filters.dimensions).sort()) {
    appendList(params, `dim.${name}`, sortedUnique(filters.dimensions[name] ?? []));
  }
  if (filters.priceMin !== null) params.set('price.min', formatMoney(filters.priceMin));
  if (filters.priceMax !== null) params.set('price.max', formatMoney(filters.priceMax));
  if (filters.onSale) params.set('onSale', '1');
  if (filters.inStockOnly) params.set('inStockOnly', '1');
  if (filters.fulfilment) params.set('fulfilment', filters.fulfilment);
  return params;
}

const isMarketParam = (key: string) =>
  key === 'sort' ||
  key.startsWith('dim.') ||
  (SCALAR_KEYS as readonly string[]).includes(key) ||
  MARKET_LIST_FILTER_KEYS.some((list) => key === list || key === `${list}[]`);

export function serializeMarketUrlState(state: MarketUrlState, base?: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams();
  if (base) {
    for (const [key, value] of base) if (!isMarketParam(key)) next.append(key, value);
  }
  for (const [key, value] of marketFiltersToParams(state.filters)) next.append(key, value);
  if (state.sort) next.set('sort', state.sort);
  return next;
}

export const marketFiltersKey = (filters: MarketFilters): string => marketFiltersToParams(filters).toString();

export function countActiveMarketFilters(filters: MarketFilters): number {
  let count = 0;
  for (const key of MARKET_LIST_FILTER_KEYS) count += filters[key].length;
  for (const values of Object.values(filters.dimensions)) count += values.length;
  if (filters.priceMin !== null || filters.priceMax !== null) count += 1;
  if (filters.onSale) count += 1;
  if (filters.inStockOnly) count += 1;
  if (filters.fulfilment) count += 1;
  return count;
}

export const hasActiveMarketFilters = (filters: MarketFilters): boolean => countActiveMarketFilters(filters) > 0;

const totalFilterValues = (filters: MarketFilters): number => {
  let total = 0;
  for (const key of MARKET_LIST_FILTER_KEYS) total += filters[key].length;
  for (const values of Object.values(filters.dimensions)) total += values.length;
  if (filters.priceMin !== null) total += 1;
  if (filters.priceMax !== null) total += 1;
  if (filters.onSale) total += 1;
  if (filters.inStockOnly) total += 1;
  if (filters.fulfilment) total += 1;
  return total;
};

export const canAddMarketFilterValue = (filters: MarketFilters): boolean =>
  totalFilterValues(filters) < MARKET_FILTER_LIMITS.valuesTotal;

export function toggleMarketListValue(
  filters: MarketFilters,
  key: MarketListFilterKey,
  value: string,
): MarketFilters {
  const current = filters[key] as readonly string[];
  if (current.includes(value)) {
    return { ...filters, [key]: current.filter((entry) => entry !== value) };
  }
  const normalized = normalizeListValue(key, value);
  if (
    normalized === null ||
    current.length >= MARKET_FILTER_LIMITS.valuesPerKey ||
    !canAddMarketFilterValue(filters)
  ) {
    return filters;
  }
  return { ...filters, [key]: sortedUnique([...current, normalized]) };
}

export function toggleMarketDimensionValue(
  filters: MarketFilters,
  name: string,
  value: string,
  isMulti = true,
): MarketFilters {
  const current = filters.dimensions[name] ?? [];
  const dimensions = { ...filters.dimensions };
  if (current.includes(value)) {
    const remaining = current.filter((entry) => entry !== value);
    if (remaining.length > 0) dimensions[name] = remaining;
    else delete dimensions[name];
    return { ...filters, dimensions };
  }
  const normalized = normalizeListValue('dimension', value);
  if (
    normalized === null ||
    !SLUG.test(name) ||
    (isMulti && current.length >= MARKET_FILTER_LIMITS.valuesPerKey) ||
    ((isMulti || current.length === 0) && !canAddMarketFilterValue(filters))
  ) {
    return filters;
  }
  dimensions[name] = isMulti ? sortedUnique([...current, normalized]) : [normalized];
  return { ...filters, dimensions };
}

export function withMarketPriceRange(
  filters: MarketFilters,
  minRaw: string,
  maxRaw: string,
): MarketFilters | null {
  const min = minRaw.trim() === '' ? null : parseMoney(minRaw.replace(/[,\s₦]/g, ''));
  const max = maxRaw.trim() === '' ? null : parseMoney(maxRaw.replace(/[,\s₦]/g, ''));
  if ((minRaw.trim() !== '' && min === null) || (maxRaw.trim() !== '' && max === null)) return null;
  if (min !== null && max !== null && min > max) return null;
  return { ...filters, priceMin: min, priceMax: max };
}

export const marketUrlStatesEqual = (a: MarketUrlState, b: MarketUrlState): boolean =>
  a.sort === b.sort && marketFiltersKey(a.filters) === marketFiltersKey(b.filters);
