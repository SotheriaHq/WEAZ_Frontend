/** The same retained collection opener is the only valid return target. */
export interface CollectionProductReturn {
  collectionId: string;
  productId: string;
  sessionScope: number;
  identity: string | null;
  opened: boolean;
  opener: HTMLElement;
  x: number;
  y: number;
  ancestors: { element: HTMLElement; x: number; y: number }[];
}

export function captureCollectionProductReturn(
  collection: HTMLElement,
  collectionId: string,
  productId: string,
  sessionScope: number,
  identity: string | null,
): CollectionProductReturn | null {
  const card = Array.from(collection.querySelectorAll<HTMLElement>('[data-product-id]'))
    .find((node) => node.dataset.productId === productId && node.querySelector('[data-product-opener]'));
  const opener = card?.querySelector<HTMLElement>('[data-product-opener]');
  if (!opener || !opener.isConnected) return null;
  const ancestors: CollectionProductReturn['ancestors'] = [];
  for (let node = opener.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) {
      ancestors.push({ element: node, x: node.scrollLeft, y: node.scrollTop });
    }
  }
  return { collectionId, productId, sessionScope, identity, opened: false, opener, x: window.scrollX, y: window.scrollY, ancestors };
}

export function restoreCollectionProductReturn(entry: CollectionProductReturn, collection: HTMLElement): boolean {
  if (!entry.opened || !entry.opener.isConnected || !collection.contains(entry.opener) || collection.hidden || collection.inert) return false;
  entry.opener.focus({ preventScroll: true });
  for (const position of entry.ancestors) {
    if (position.element.isConnected) position.element.scrollTo({ left: position.x, top: position.y, behavior: 'instant' });
  }
  window.scrollTo({ left: entry.x, top: entry.y, behavior: 'instant' });
  return true;
}
