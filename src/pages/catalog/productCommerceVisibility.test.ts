import { describe, expect, it } from 'vitest';
import detail from './ProductDetailsPage.tsx?raw';
import overlay from '@/components/catalog/InlineProductDetail.tsx?raw';
import { isBrandAccountBlockedFromBagging } from '@/lib/baggingAccess';
import { resolveSearchResultRoute } from '@/lib/searchRouting';
describe('product entry route and bag action parity',()=>{
 it('uses UUID source route for product search',()=>{
  const item={id:'e65d6fd8-889a-4b96-857d-95b93adbd069',type:'product',href:'/p/fixture'} as any;
  expect(resolveSearchResultRoute(item,'fixture').to).toBe('/products/'+item.id);
 });
 it('blocks every BRAND account and keeps eligible buyer behavior',()=>{
  expect(isBrandAccountBlockedFromBagging({type:'BRAND'} as any)).toBe(true);
  expect(isBrandAccountBlockedFromBagging({type:'REGULAR'} as any)).toBe(false);
  for(const source of [detail,overlay]){
   expect(source).toContain('isBrandAccountBlockedFromBagging(currentUser)');
   expect(source).toMatch(/disabled=\{brandBlocked \|\|/);
   expect(source).toContain('BRAND_BAG_BLOCKED_MESSAGE');
   expect(source).toContain('aru-bag-action-pulse');
   expect(source).toContain('isAuth && !brandBlocked');
   expect(source).toContain('getApiSecurityIdentity(), getApiSessionScope()');
   expect(source).toContain('isVerified');
   expect(source).toContain('ProductBrandConversationAction');
   expect(source).toContain('data-testid="product-primary-actions"');
   expect(source).toContain('grid-cols-[minmax(0,3fr)_minmax(0,2fr)]');
   expect(source).toContain('blocked={isOwnProduct} allowNewConversation={!brandBlocked}');
  }
 });
});
