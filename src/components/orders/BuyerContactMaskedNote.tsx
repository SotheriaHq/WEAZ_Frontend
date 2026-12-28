import React from 'react';

/**
 * Says when the brand will see the shopper's email and phone. The server
 * masks them and, on a custom order, sends its own words, because the phone
 * shows from ready for dispatch and the email from dispatch. A standard order
 * shows both at dispatch, so it keeps the words below.
 */
export const BUYER_CONTACT_MASKED_NOTE = 'Full email and phone shown once you dispatch the order';

export const BuyerContactMaskedNote: React.FC<{ masked?: boolean | null; note?: string | null }> = ({ masked, note }) =>
  masked ? (
    <p className="text-xs text-slate-500 dark:text-slate-400">{note?.trim() || BUYER_CONTACT_MASKED_NOTE}</p>
  ) : null;

export default BuyerContactMaskedNote;
