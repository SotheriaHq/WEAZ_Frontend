import { expect, type Locator, type Page } from '@playwright/test';
export const sizes=[{width:390,height:844},{width:1280,height:800},{width:1440,height:900},{width:1918,height:874}];
export async function fenceExternal(page:Page){
  await page.route('**/*', async route=>{
    const url=new URL(route.request().url());
    if(url.origin==='http://127.0.0.1:4199'||url.protocol==='data:')return route.continue();
    return route.abort();
  });
}
export async function dismiss(page:Page){const btn=page.getByRole('button',{name:'Reject optional'});if(await btn.isVisible().catch(()=>false))await btn.click();}
export async function withinViewport(control:Locator,width:number){
  await control.scrollIntoViewIfNeeded();
  const box=await control.boundingBox();expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(-1);expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
  const hit=await control.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return Boolean(hit&&(el===hit||el.contains(hit)));});expect(hit).toBe(true);
}
