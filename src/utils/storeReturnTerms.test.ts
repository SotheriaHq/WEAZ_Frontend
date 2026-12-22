import { describe, expect, it } from 'vitest';
import { editorReturnPolicyCopy, readEditorReturnPolicy, shopperReturnPolicyCopy, type StoreReturnTerms } from './storeReturnTerms';
import productEditor from '@/pages/studio/products/EditProduct.tsx?raw';
import shopperProduct from '@/pages/catalog/ProductDetailsPage.tsx?raw';
import productModal from '@/components/designs/ProductDetailModal.tsx?raw';
import settings from '@/components/store/wizard/StorePoliciesStep.tsx?raw';

const policy: StoreReturnTerms = {
  storeReturnsAccepted: true, itemReturnsEligible: true, returnsEligible: true, returnWindowDays: 14,
  returnConditions: ['receipt'], configuredRefundMethod: 'exchange', configuredCancellationWindow: '6h',
};

describe('store-authoritative return copy', () => {
  it('renders the saved 7 or 14 day window and seller opt-down guidance', () => {
    expect(readEditorReturnPolicy({ returnsAccepted: true, returnWindow: '14' })).toEqual({ storeReturnsAccepted: true, returnWindowDays: 14 });
    expect(editorReturnPolicyCopy(true, 7, false)).toContain('7 days');
    expect(editorReturnPolicyCopy(true, 14, true)).toContain('14 days');
    expect(editorReturnPolicyCopy(false, 14, true)).toContain('saved preference is retained');
    expect(editorReturnPolicyCopy(null, null, false)).toContain('could not be confirmed');
  });

  it('states verified shopper terms and never promises unsupported or free returns', () => {
    const copy = shopperReturnPolicyCopy(policy).join(' ');
    expect(copy).toContain('14 days');
    expect(copy).toContain('Proof of purchase');
    expect(copy).not.toContain('exchange');
    expect(copy).not.toContain('6h');
    expect(copy).not.toContain('Free returns');
    expect(shopperReturnPolicyCopy({ ...policy, returnsEligible: false }).join(' ')).toContain('not offered');
    expect(shopperReturnPolicyCopy(undefined).join(' ')).toContain('not confirmed');
  });

  it('keeps Product and shopper screens on the shared terms and does not silently clear old saved preferences', () => {
    expect(productEditor).not.toContain('Allow customers to return this item within 30 days');
    expect(productEditor).toContain('isEditMode ? form.returnsEligible');
    expect(shopperProduct).toContain('shopperReturnPolicyCopy(product.returnPolicy, product.returnsEligible)');
    expect(productModal).not.toContain('Free returns on all orders');
    expect(productModal).not.toContain('30-day return policy');
    expect(settings).toContain('Buyer self-cancellation is not currently available');
    expect(settings).toContain('Store credit and exchanges are not automated');
  });
});
