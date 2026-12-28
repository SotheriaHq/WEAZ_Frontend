import React from 'react';

export type DeliveryPlace = { city: string; state: string; country?: string } | null | undefined;

const placeKey = (value: string) =>
  value.trim().toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim().replace(/ state$/, '');

/** True when a custom item's locked price delivers somewhere other than the checkout address. */
export function deliversElsewhere(place: DeliveryPlace, checkout: { city: string; state: string }): boolean {
  if (!place || !place.state || !checkout.state) return false;
  if (placeKey(place.state) !== placeKey(checkout.state)) return true;
  return Boolean(place.city && checkout.city && placeKey(place.city) !== placeKey(checkout.city));
}

/** Says where a custom item goes, and warns when that isn't the address chosen at checkout. */
export const CustomItemDeliveryPlace: React.FC<{ place: DeliveryPlace; checkout: { city: string; state: string } }> = ({ place, checkout }) => {
  if (!place || (!place.city && !place.state)) return null;
  const where = [place.city, place.state].filter(Boolean).join(', ');
  if (!deliversElsewhere(place, checkout)) {
    return <p className="break-words text-xs text-slate-500 dark:text-slate-400" data-testid="custom-item-delivery-place">Delivers to {where}</p>;
  }
  return (
    <p role="status" className="break-words text-xs font-semibold text-slate-900 dark:text-white" data-testid="custom-item-delivery-place">
      This piece is priced for delivery to {where}, not the address above. To send it there, open it from your bag and lock its price again.
    </p>
  );
};
