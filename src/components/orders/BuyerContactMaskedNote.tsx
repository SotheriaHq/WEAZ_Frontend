import React from 'react';

/**
 * Brands see the shopper's email and phone only once the order is
 * dispatched. Until then the server sends masked values, and this note
 * says when the full details will show.
 */
export const BUYER_CONTACT_MASKED_NOTE = 'Full email and phone shown once you dispatch the order';

export const BuyerContactMaskedNote: React.FC<{ masked?: boolean | null }> = ({ masked }) =>
  masked ? (
    <p className="text-xs text-slate-500 dark:text-slate-400">{BUYER_CONTACT_MASKED_NOTE}</p>
  ) : null;

export default BuyerContactMaskedNote;
