export interface StoreReturnTerms {
  storeReturnsAccepted: boolean | null;
  itemReturnsEligible: boolean;
  returnsEligible: boolean;
  returnWindowDays: number | null;
  returnConditions: string[];
  configuredRefundMethod: string | null;
  configuredCancellationWindow: string | null;
}

const returnConditionLabels: Record<string, string> = {
  unworn: 'Unworn with tags attached',
  'original-packaging': 'Original packaging',
  receipt: 'Proof of purchase',
  undamaged: 'Undamaged condition',
};

export function readEditorReturnPolicy(policy: { returnsAccepted?: boolean; returnWindow?: string } | null | undefined) {
  return {
    storeReturnsAccepted: typeof policy?.returnsAccepted === 'boolean' ? policy.returnsAccepted : null,
    returnWindowDays: policy?.returnWindow === '7' || policy?.returnWindow === '14' ? Number(policy.returnWindow) : null,
  };
}

export function editorReturnPolicyCopy(accepted: boolean | null, days: number | null, savedOptIn: boolean) {
  if (accepted === false) return 'Returns are disabled in Store Settings.' + (savedOptIn ? ' This item’s saved preference is retained but not currently available to shoppers.' : '');
  if (accepted === null) return 'Store return settings could not be confirmed. Check Store Settings.';
  return days === 7 || days === 14 ? `Store return window: ${days} days. This item can opt out of discretionary returns.` : 'The store return window is not confirmed. Check Store Settings.';
}

export function shopperReturnPolicyCopy(policy?: StoreReturnTerms | null, itemReturnsEligible?: boolean): string[] {
  if (policy?.returnsEligible === false || itemReturnsEligible === false) {
    return ['Discretionary returns are not offered for this item. Contact support about damaged, incorrect or defective orders.'];
  }
  if (!policy || policy.storeReturnsAccepted !== true || ![7, 14].includes(policy.returnWindowDays ?? 0)) {
    return ['Return terms are not confirmed. Contact the brand or support before ordering.'];
  }
  const conditions = (Array.isArray(policy.returnConditions) ? policy.returnConditions : []).map((condition) => returnConditionLabels[condition]).filter(Boolean);
  return [
    `Brand return period for eligible items: ${policy.returnWindowDays} days. Contact the brand or support to arrange a return.`,
    ...(conditions.length ? [`Conditions: ${conditions.join(', ')}.`] : []),
    'Approved payment refunds are processed through the original payment method.',
  ];
}
