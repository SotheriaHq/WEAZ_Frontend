export function readStoreCustomOrderCapabilities(shippingRules: unknown) {
  const rules = shippingRules && typeof shippingRules === 'object' && !Array.isArray(shippingRules)
    ? shippingRules as Record<string, unknown> : {};
  const value = rules.customOrderSettings;
  const settings = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const customOrdersAllowed = settings.customOrdersEnabled !== false;
  return { customOrdersAllowed, rushAllowed: customOrdersAllowed && settings.rushSupported !== false };
}

export const storeCapabilityUnavailable = 'Store custom-order settings could not be confirmed. Reload the store settings before enabling custom orders.';
export const storeCustomOrdersOff = 'Custom orders are disabled in Store Settings. Enable them there before offering custom orders.';
export const storeRushOrdersOff = 'Rush orders are disabled in Store Settings. Enable them there before offering rush production.';
