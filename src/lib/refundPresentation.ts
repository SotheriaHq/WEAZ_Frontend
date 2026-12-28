export type RefundAudience = 'buyer' | 'brand' | 'admin';

// Staff read the same refund state, but the buyer's wording ("Your refund",
// "Contact ARU") is wrong on a brand or admin screen.
const staffDescriptions: Record<string, Record<Exclude<RefundAudience, 'buyer'>, string>> = {
  REQUESTED: {
    admin: 'The refund is recorded and waiting to be sent to the payment provider.',
    brand: "The shopper's refund is recorded and waiting to be sent to the payment provider.",
  },
  SUBMITTING: {
    admin: 'ARU is sending the refund to the payment provider. This does not confirm bank credit.',
    brand: "ARU is sending the shopper's refund to the payment provider.",
  },
  PROCESSING: {
    admin: 'The payment provider is processing the refund. Bank credit is not yet confirmed.',
    brand: "The payment provider is processing the shopper's refund.",
  },
  FAILED: {
    admin: 'The refund did not complete. The unsuccessful attempt is recorded for retry.',
    brand: "The shopper's refund did not complete yet. ARU will retry it.",
  },
  NEEDS_ATTENTION: {
    admin: "The refund could not be confirmed with the payment provider. Check the provider's result in Finance before retrying.",
    brand: "The shopper's refund is waiting on ARU to confirm the payment provider's result. No action is needed from you.",
  },
  SETTLED: {
    admin: "The payment provider confirmed the refund. The shopper's bank may take more time to show the credit.",
    brand: "The payment provider confirmed the shopper's refund.",
  },
};

export function describeRefund(
  status: unknown,
  audience: RefundAudience = 'buyer',
): { title: string; description: string } | null {
  const buyer = describeBuyerRefund(status);
  if (!buyer || audience === 'buyer') return buyer;
  const staff = staffDescriptions[String(status).trim().toUpperCase()]?.[audience];
  return staff ? { ...buyer, description: staff } : buyer;
}

function describeBuyerRefund(status: unknown): { title: string; description: string } | null {
  if (typeof status !== 'string' || !status.trim()) return null;
  switch (status.trim().toUpperCase()) {
    case 'REQUESTED':
      return { title: 'Refund requested', description: 'Your refund request is recorded and waiting to be sent to the payment provider.' };
    case 'SUBMITTING':
      return { title: 'Refund being submitted', description: 'ARU is sending your refund to the payment provider. This does not confirm bank credit.' };
    case 'PROCESSING':
      return { title: 'Refund processing', description: 'The payment provider is processing your refund. Bank credit is not yet confirmed.' };
    case 'FAILED':
      return { title: 'Refund retry pending', description: 'Your refund has not completed. ARU has recorded the unsuccessful attempt for retry.' };
    case 'NEEDS_ATTENTION':
      return { title: 'ARU is checking this refund', description: 'Your refund request remains recorded. ARU is confirming the result with the payment provider. For help, write to support@weaz.me with your order number.' };
    case 'SETTLED':
      return { title: 'Refund processed by the payment provider', description: 'The provider confirmed processing. Your bank or original payment method may take additional time to show the credit.' };
    default:
      return { title: 'Refund status being verified', description: 'ARU has not confirmed completion. Refresh the order for the latest refund status.' };
  }
}
