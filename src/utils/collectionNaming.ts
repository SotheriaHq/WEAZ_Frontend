
export const CollectionContext = {
  DESIGN: 'design',
  STORE: 'store',
  GENERIC: 'generic',
} as const;

export type CollectionContextType = typeof CollectionContext[keyof typeof CollectionContext];

export interface CollectionLabels {
  singular: string;
  plural: string;
  article: string;
  action: {
    create: string;
    edit: string;
    view: string;
    delete: string;
    publish: string;
  };
  owner: {
    singular: string;
    plural: string;
  };
}

const DESIGN_LABELS: CollectionLabels = {
  singular: 'Design',
  plural: 'Designs',
  article: 'a',
  action: {
    create: 'Create Design',
    edit: 'Edit Design',
    view: 'View Design',
    delete: 'Delete Design',
    publish: 'Publish Design',
  },
  owner: {
    singular: 'Designer',
    plural: 'Designers',
  },
};

const STORE_LABELS: CollectionLabels = {
  singular: 'Collection',
  plural: 'Collections',
  article: 'a',
  action: {
    create: 'Create Collection',
    edit: 'Edit Collection',
    view: 'View Collection',
    delete: 'Delete Collection',
    publish: 'Publish Collection',
  },
  owner: {
    singular: 'Brand',
    plural: 'Brands',
  },
};

const GENERIC_LABELS: CollectionLabels = {
  singular: 'Collection',
  plural: 'Collections',
  article: 'a',
  action: {
    create: 'Create',
    edit: 'Edit',
    view: 'View',
    delete: 'Delete',
    publish: 'Publish',
  },
  owner: {
    singular: 'Creator',
    plural: 'Creators',
  },
};

export function getCollectionLabels(context: CollectionContextType): CollectionLabels {
  switch (context) {
    case CollectionContext.DESIGN:
      return DESIGN_LABELS;
    case CollectionContext.STORE:
      return STORE_LABELS;
    default:
      return GENERIC_LABELS;
  }
}

export function getCollectionLabel(context: CollectionContextType, isPlural = false): string {
  const labels = getCollectionLabels(context);
  return isPlural ? labels.plural : labels.singular;
}

export function inferCollectionContext(collection: {
  isAvailableInStore?: boolean;
  productsCount?: number;
  products?: unknown[];
  mediasCount?: number;
  medias?: unknown[];
}): CollectionContextType {
  if (collection.isAvailableInStore === true) {
    return CollectionContext.STORE;
  }

  const productCount = collection.productsCount ?? collection.products?.length ?? 0;
  if (productCount > 0) {
    return CollectionContext.STORE;
  }

  const mediaCount = collection.mediasCount ?? collection.medias?.length ?? 0;
  if (mediaCount > 0 && productCount === 0) {
    return CollectionContext.DESIGN;
  }

  return CollectionContext.GENERIC;
}

export function formatCollectionCount(
  count: number,
  context: CollectionContextType
): string {
  const labels = getCollectionLabels(context);
  return `${count} ${count === 1 ? labels.singular : labels.plural}`;
}

export function getEmptyStateMessage(context: CollectionContextType): {
  title: string;
  description: string;
  action: string;
} {
  switch (context) {
    case CollectionContext.DESIGN:
      return {
        title: 'No Designs Yet',
        description: 'Create your first design to showcase your creative vision',
        action: 'Create Design',
      };
    case CollectionContext.STORE:
      return {
        title: 'No Collections Yet',
        description: 'Create a collection to organize your products',
        action: 'Create Collection',
      };
    default:
      return {
        title: 'Nothing Here',
        description: 'Get started by creating something new',
        action: 'Create',
      };
  }
}

export type CollectionType = 
  | 'STANDARD'
  | 'SEASONAL'
  | 'LIMITED'
  | 'CAPSULE'
  | 'LOOKBOOK'
  | 'EDITORIAL';

export function isStoreCollectionType(type: CollectionType): boolean {
  return ['STANDARD', 'SEASONAL', 'LIMITED', 'CAPSULE'].includes(type);
}

export function isDesignCollectionType(type: CollectionType): boolean {
  return ['LOOKBOOK', 'EDITORIAL'].includes(type);
}

export default {
  CollectionContext,
  getCollectionLabels,
  getCollectionLabel,
  inferCollectionContext,
  formatCollectionCount,
  getEmptyStateMessage,
  isStoreCollectionType,
  isDesignCollectionType,
};
