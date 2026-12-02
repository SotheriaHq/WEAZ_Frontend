import type { MarketFacetOption, MarketFacets } from '@/api/MarketV2Api';

/**
 * Keep Market category options in a stable order and prevent options from
 * vanishing when active filters narrow results or produce an empty list.
 *
 * Baseline options come from the unfiltered catalogue/section facets. Each
 * baseline option keeps its slot; live counts come from the latest filtered
 * facets, and categories omitted due to zero filtered matches remain visible as
 * disabled (except already-selected categories, which remain toggleable so the
 * shopper can deselect them).
 */
export function mergeStableMarketCategories(
  baseline: readonly MarketFacetOption[],
  current: readonly MarketFacetOption[] | undefined,
  selectedCategoryIds: readonly string[],
): MarketFacetOption[] {
  const currentList = current ?? [];
  if (baseline.length === 0) return [...currentList];

  const selected = new Set(selectedCategoryIds);
  const currentByValue = new Map(currentList.map((option) => [option.value, option]));
  const seen = new Set<string>();
  const merged: MarketFacetOption[] = [];

  for (const baseOption of baseline) {
    seen.add(baseOption.value);
    const live = currentByValue.get(baseOption.value);
    if (live) {
      merged.push(
        selected.has(live.value) && live.disabled ? { ...live, disabled: false } : live,
      );
    } else {
      const isSelected = selected.has(baseOption.value);
      merged.push({
        ...baseOption,
        count: 0,
        disabled: !isSelected,
      });
    }
  }

  for (const live of currentList) {
    if (seen.has(live.value)) continue;
    seen.add(live.value);
    merged.push(
      selected.has(live.value) && live.disabled ? { ...live, disabled: false } : live,
    );
  }

  return merged;
}

/**
 * Return facets with a stable category list backed by `baselineCategories`.
 * When filtered results return empty and `facets` is null, still surfaces the
 * baseline categories (disabled with count 0 unless selected) if any exist.
 */
export function withStableMarketCategoryFacets(
  facets: MarketFacets | null,
  baselineCategories: readonly MarketFacetOption[],
  selectedCategoryIds: readonly string[],
): MarketFacets | null {
  if (!facets && baselineCategories.length === 0) return null;
  const stableCategories = mergeStableMarketCategories(
    baselineCategories,
    facets?.categories,
    selectedCategoryIds,
  );
  if (!facets) {
    return {
      audience: [],
      categories: stableCategories,
      categoryTypes: [],
      brands: [],
      tags: [],
      colors: [],
      sizes: [],
      fulfilment: [],
      onSale: [],
      inStockOnly: [],
      dimensions: [],
      price: null,
      customFitCount: null,
    };
  }
  return {
    ...facets,
    categories: stableCategories,
  };
}
