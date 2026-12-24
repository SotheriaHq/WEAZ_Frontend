import type { Page, TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
export const sizes=[{width:1280,height:800},{width:1440,height:900},{width:1918,height:874}];
export const originURL='http://127.0.0.1:4199';
export async function fenceExternal(page:Page){
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===originURL||url.protocol==='data:')return route.continue();
   return route.abort();
 });
}
export async function inspect(page:Page,info:TestInfo,label:string,path:string,marker:()=>Promise<unknown>){
 const failures:string[]=[];
 page.on('pageerror',e=>failures.push(e.message.slice(0,160)));
 await page.goto(path,{waitUntil:'domcontentloaded'});
 const reject=page.getByRole('button',{name:'Reject optional'});
 if(await reject.isVisible().catch(()=>false))await reject.click();
 let expected=true;try{await marker()}catch{expected=false}
 await page.waitForTimeout(500);
 const m=await page.evaluate(()=>{
   const visible=(e:Element)=>{const a=e.getBoundingClientRect(),s=getComputedStyle(e);return a.width>2&&a.height>2&&a.bottom>0&&a.top<innerHeight&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0';};
   const describe=(e:Element)=>({tag:e.tagName,text:(e.textContent??'').trim().replace(/\s+/g,' ').slice(0,100),w:Math.round(e.getBoundingClientRect().width),x:Math.round(e.getBoundingClientRect().x)});
   const overflow=[] as ReturnType<typeof describe>[];
   const trunc=[] as ReturnType<typeof describe>[];
   const clippedControls=[] as ReturnType<typeof describe>[];
   for(const e of Array.from(document.querySelectorAll('body *'))){
     if(!visible(e)||!(e instanceof HTMLElement)||e.closest('[aria-hidden=true]')||!e.childElementCount&&!(e.textContent??'').trim())continue;
     const rect=e.getBoundingClientRect(),style=getComputedStyle(e);
     if((rect.right>innerWidth+3||rect.left<-3) && ['BUTTON','INPUT','SELECT','A'].includes(e.tagName))clippedControls.push(describe(e));
     if((style.textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+2)|| (style.webkitLineClamp!=='none'&&Number(style.webkitLineClamp)>0&&e.scrollHeight>e.clientHeight+2))trunc.push(describe(e));
     if(e.scrollWidth>e.clientWidth+3&&style.overflowX==='visible'&&rect.right>innerWidth+3)overflow.push(describe(e));
   }
   return {documentOverflow:document.documentElement.scrollWidth-innerWidth,title:document.title,heading:Array.from(document.querySelectorAll('h1,h2')).filter(visible).slice(0,6).map(e=>(e.textContent??'').trim().slice(0,100)),trunc:trunc.slice(0,12),overflow:overflow.slice(0,12),clippedControls:clippedControls.slice(0,12)};
 });
 const result={label,fixtureState:label==='Studio-Staff'?'PLACEHOLDER':label==='Messages'?'EMPTY_ONLY':'SYNTHETIC',requested:path,actual:new URL(page.url()).pathname+new URL(page.url()).search,viewport:page.viewportSize(),expected,errors:failures,...m};
 await fs.writeFile(info.outputPath(label+'.json'),JSON.stringify(result));
 await page.screenshot({path:info.outputPath(label+'.png'),animations:'disabled'}).catch(()=>{});
 console.log('AUDIT',JSON.stringify(result));
}
