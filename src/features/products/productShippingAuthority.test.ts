import { describe, expect, it } from 'vitest';
import editor from '@/pages/studio/products/EditProduct.tsx?raw';
import job from './productPublishJob.ts?raw';
import productApi from '@/api/ProductApi.ts?raw';
import storeSettings from '@/components/settings/tabs/StorePoliciesSettings.tsx?raw';
import storeSetup from '@/components/store/wizard/StorePoliciesStep.tsx?raw';
import brandCustomOrder from '@/components/custom-orders/CustomOrderConfigurationEditor.tsx?raw';
import shopperCustomOrder from '@/pages/custom-orders/CustomOrderComposerPage.tsx?raw';

describe('product delivery destinations', () => {
  it('does not edit or submit store delivery countries from product and brand custom-order forms', () => {
    expect(editor).toContain('Shipping destinations are managed in Store Settings.');
    expect(editor).not.toMatch(/Ship To Countries|updateStorePolicies|shippingRegions|customsRegion/);
    expect(job).not.toMatch(/updateStorePolicies|shippingRegionsToPersist/);
    expect(productApi).not.toContain('payload.customsRegion');
    expect(brandCustomOrder).not.toMatch(/updateStorePolicies|shippingRegions|customsRegion/);
  });

  it('keeps delivery policy editable in Store Settings and the shopper address intact', () => {
    expect(storeSettings).toMatch(/updateStorePolicies\(\{\s*shippingRegions: data.shippingRegions/);
    expect(storeSetup).toContain('onChange({ shippingRegions:');
    expect(shopperCustomOrder).toContain('setCountry(next)');
    expect(shopperCustomOrder).toContain('country: country.trim()');
  });
});
