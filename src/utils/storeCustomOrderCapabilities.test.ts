import { describe, expect, it } from 'vitest';
import { readStoreCustomOrderCapabilities } from './storeCustomOrderCapabilities';
import product from '@/pages/studio/products/EditProduct.tsx?raw';
import design from '@/pages/catalog/CreateDesign.tsx?raw';
import configuration from '@/components/custom-orders/CustomOrderConfigurationEditor.tsx?raw';

describe('store custom ordering authority', () => {
  it('uses explicit stored flags without disabling existing unconfigured brands', () => {
    expect(readStoreCustomOrderCapabilities(null)).toEqual({ customOrdersAllowed: true, rushAllowed: true });
    expect(readStoreCustomOrderCapabilities({ customOrderSettings: { customOrdersEnabled: true, rushSupported: false } })).toEqual({ customOrdersAllowed: true, rushAllowed: false });
    expect(readStoreCustomOrderCapabilities({ customOrderSettings: { customOrdersEnabled: false, rushSupported: true } })).toEqual({ customOrdersAllowed: false, rushAllowed: false });
  });
  it('prevents enabling while policy is OFF or unconfirmed, permits explicit item opt-down and never silently clears saved config', () => {
    expect(product).toContain('disabled={!form.customOrderEnabled && storeCustomOrdersAllowed !== true}');
    expect(product).toContain('if (nextValue && storeCustomOrdersAllowed !== true) return;');
    expect(configuration).toContain('disabled={disabled || (storeRushAllowed !== true && !form.rushEnabled)}');
    expect(configuration).toContain("!event.target.checked || storeRushAllowed === true");
    expect(configuration).toContain('!configuration?.rushEnabled');
  });
  it('guards design publish and product publish while keeping creative draft saves', () => {
    expect(design).toContain('storeCustomOrdersAllowed === true &&');
    expect(design).toContain('You can still save the design as a draft.');
    expect(design).toContain('isEditMode && id && storeCustomOrdersAllowed === true');
    expect(product).toContain('shouldValidatePublish && storeCustomOrdersAllowed !== true');
  });
});
