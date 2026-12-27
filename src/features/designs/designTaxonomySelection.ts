import type { CategoryOption } from '@/api/BrandApi';

type Selection = { categoryId: string; categoryTypeId: string };

/** Pending or failed taxonomy requests are not authoritative removals. */
export function reconcileDesignTaxonomySelection(
  selection: Selection,
  categories: CategoryOption[],
  ready: boolean,
): Selection {
  if (!ready) return selection;
  const category = categories.find(item => item.id === selection.categoryId);
  if (!category) return { categoryId: '', categoryTypeId: '' };
  return {
    categoryId: selection.categoryId,
    categoryTypeId: category.types?.some(item => item.id === selection.categoryTypeId)
      ? selection.categoryTypeId : '',
  };
}

export function hasValidDesignTaxonomySelection(
  selection: Selection,
  categories: CategoryOption[],
  ready: boolean,
): boolean {
  if (!ready || !selection.categoryId || !selection.categoryTypeId) return false;
  const reconciled = reconcileDesignTaxonomySelection(selection, categories, ready);
  return Boolean(reconciled.categoryId && reconciled.categoryTypeId);
}
