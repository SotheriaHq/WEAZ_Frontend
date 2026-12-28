import React from 'react';

/**
 * Brands see the shopper's email and phone only once the order is
 * dispatched. Until then the server sends masked values, and this note
 * says when the full details will show.
 */
export const BUYER_CONTACT_MASKED_NOTE = 'Full email and phone shown once you dispatch the order';

/**
 * Custom orders can show the phone before dispatch (from "ready for dispatch"),
 * and then the server says which details are visible in `note`. Its words win
 * over the fixed line; standard orders send no note and keep the fixed line.
 */
export const BuyerContactMaskedNote: React.FC<{ masked?: boolean | null; note?: string | null }> = ({ masked, note }) => {
  const serverNote = typeof note === 'string' ? note.trim() : '';
  if (serverNote) return <p className="text-xs text-slate-500 dark:text-slate-400">{serverNote}</p>;
  return masked ? (
    <p className="text-xs text-slate-500 dark:text-slate-400">{BUYER_CONTACT_MASKED_NOTE}</p>
  ) : null;
};

export default BuyerContactMaskedNote;
