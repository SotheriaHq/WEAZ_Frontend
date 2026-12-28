export type ProfileOrderSelection = { kind: 'standard' | 'custom'; id: string };

/** An order link opens the Orders tab, even when it was saved or shared without `tab=orders`. */
export const opensProfileOrders = (params: URLSearchParams): boolean => {
  const tab = params.get('tab');
  if (tab) return tab === 'orders';
  const kind = params.get('kind');
  return (kind === 'standard' || kind === 'custom') && Boolean(params.get('orderId')?.trim());
};

/** The address for one order in the shopper's profile, complete enough to reload or share. */
export const withProfileOrder = (
  previous: URLSearchParams,
  selection: ProfileOrderSelection,
): URLSearchParams => {
  const next = new URLSearchParams(previous);
  next.set('tab', 'orders');
  next.set('kind', selection.kind);
  next.set('orderId', selection.id);
  return next;
};
