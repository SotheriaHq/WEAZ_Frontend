import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './_middleware';
const env={VITE_APP_ENV:'production',SEO_PUBLIC_ORIGIN:'https://fixture.invalid',VITE_API_BASE_URL:'https://api.fixture.invalid'};
const context=(path:string,userAgent='browser')=>({
 request:new Request('https://fixture.invalid'+path,{headers:{'user-agent':userAgent}}), env,
 next:async()=>new Response('<html>SPA</html>',{headers:{'Content-Type':'text/html'}}),
}) as unknown as Parameters<typeof onRequest>[0];
afterEach(()=>{vi.unstubAllGlobals();});
describe('current SEO eligibility stays authoritative at the edge',()=>{
 it('does not cache dynamic canonical redirect and rechecks it on later request',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(new Response(null,{status:301,headers:{Location:'/p/fixture','Cache-Control':'public, max-age=300'}}))
   .mockResolvedValueOnce(new Response(null,{status:404}));
  vi.stubGlobal('fetch',fetch);
  const first=await onRequest(context('/products/fixture-id'));
  expect(first.status).toBe(301);expect(first.headers.get('Cache-Control')).toContain('no-store');
  const later=await onRequest(context('/products/fixture-id'));
  expect(later.status).toBe(200);expect(later.headers.get('Location')).toBeNull();expect(fetch).toHaveBeenCalledTimes(2);
 });
 it('rejects cross-origin redirect',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status:301,headers:{Location:'https://other.invalid/p/fixture'}})));
  const response=await onRequest(context('/products/fixture-id'));
  expect(response.status).toBe(200);expect(response.headers.get('Location')).toBeNull();
 });
 it('does not cache dynamic bot metadata even when upstream claims public cache',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(new Response('<html>Public item</html>',{headers:{'Content-Type':'text/html','Cache-Control':'public, max-age=300'}}))
   .mockResolvedValueOnce(new Response('<html>Not found</html>',{status:404,headers:{'Content-Type':'text/html'}}));
  vi.stubGlobal('fetch',fetch);
  const first=await onRequest(context('/p/fixture','Googlebot'));expect(first.headers.get('Cache-Control')).toBe('no-store');
  const later=await onRequest(context('/p/fixture','Googlebot'));
  expect(later.status).toBe(404);expect(later.headers.get('Cache-Control')).toBe('no-store');
  expect(later.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');expect(await later.text()).not.toContain('Public item');
 });
});
