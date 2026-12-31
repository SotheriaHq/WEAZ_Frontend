'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { applyPinnedPatch, DIST } = require('./patch-emoji-picker-category.cjs');
const root = path.resolve(__dirname, '..', 'node_modules', 'emoji-picker-react');
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for (const [name, hashes] of Object.entries(DIST)) assert.equal(digest(path.join(root,'dist',name)),hashes[1],name);
applyPinnedPatch(root);
for (const [name, hashes] of Object.entries(DIST)) assert.equal(digest(path.join(root,'dist',name)),hashes[1],name);
// A changed upstream file fails before other distribution bytes are touched.
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'aru-emoji-picker-contract-'));
try {
  fs.copyFileSync(path.join(root,'package.json'),path.join(scratch,'package.json'));
  fs.mkdirSync(path.join(scratch,'dist'));
  for(const name of Object.keys(DIST))fs.copyFileSync(path.join(root,'dist',name),path.join(scratch,'dist',name));
  const corrupt=path.join(scratch,'dist','emoji-picker-react.cjs.production.min.js');
  fs.appendFileSync(corrupt,'\n// deliberately unknown bytes');
  assert.throws(()=>applyPinnedPatch(scratch),/Unexpected locked emoji picker distribution/);
  for(const name of Object.keys(DIST).filter(x=>!x.endsWith('.production.min.js')))assert.equal(digest(path.join(scratch,'dist',name)),DIST[name][1]);
} finally { fs.rmSync(scratch,{recursive:true,force:true}); }

function exercise(name) {
  const source=fs.readFileSync(path.join(root,'dist',name),'utf8');
  const begin=source.indexOf('var aruCategoryControllers = new WeakMap();');
  const end=source.indexOf(name.endsWith('.production.min.js')?'function Wa(){':'function useActiveCategoryScrollDetection',begin);
  assert(begin>=0&&end>begin);
  const module={exports:{}}, frames=new Map(), listeners=new Map();
  let frameId=0, observer=null;
  const body={scrollTop:0,scrollHeight:1870,clientHeight:300,clientTop:2,
    getBoundingClientRect:()=>({top:100,bottom:404}),
    querySelectorAll:()=>rows,
    addEventListener:(key,fn)=>listeners.set(key,fn),
    removeEventListener:(key,fn)=>{if(listeners.get(key)===fn)listeners.delete(key);},
  };
  const row=(id,offset,height)=>({
    getAttribute:key=>key==='data-name'?id:null,
    getClientRects:()=>height?[{}]:[],
    getBoundingClientRect:()=>({top:102+offset-body.scrollTop,bottom:102+offset+height-body.scrollTop,height}),
  });
  const rows=[row('suggested',0,0),row('smileys_people',0,1080),row('animals_nature',1080,300),row('food_drink',1380,360),row('flags',1740,130)];
  class IntersectionObserver {
    constructor(callback,options){this.callback=callback;this.options=options;this.disconnected=false;observer=this;}
    observe(){}
    disconnect(){this.disconnected=true;}
  }
  vm.runInNewContext(source.slice(begin,end)+'\nmodule.exports={aruCategoryInstall,aruCategoryScroll};',{
    module,IntersectionObserver,requestAnimationFrame:fn=>{const id=++frameId;frames.set(id,fn);return id;},
    cancelAnimationFrame:id=>frames.delete(id),
  });
  const {aruCategoryInstall,aruCategoryScroll}=module.exports;
  const selected=[],visible=[];
  const off=aruCategoryInstall(body,id=>selected.push(id),ids=>visible.push([...ids]));
  const flush=()=>{let i=0;while(frames.size){assert(++i<=10,'bounded scheduled work');const [id,fn]=[...frames.entries()][0];frames.delete(id);fn();}};
  assert.equal(observer.options.root,body);
  flush();assert.equal(selected.at(-1),'smileys_people');
  aruCategoryScroll(body,'animals_nature');flush();
  assert.equal(body.scrollTop,1080);assert.equal(selected.at(-1),'animals_nature');
  assert(visible.at(-1).includes('animals_nature'));
  // A sticky previous category in an observer delivery is not authority.
  observer.callback([{target:rows[1],intersectionRatio:0.05},{target:rows[2],intersectionRatio:1}]);flush();
  assert.equal(selected.at(-1),'animals_nature');
  aruCategoryScroll(body,'food_drink');
  // A real manual wheel during the bounded corrective frames supersedes click.
  listeners.get('wheel')({type:'wheel'});body.scrollTop=1100;listeners.get('scroll')();flush();
  assert.equal(selected.at(-1),'animals_nature');assert.equal(body.scrollTop,1100);
  aruCategoryScroll(body,'flags');flush();
  assert.equal(body.scrollTop,1570);assert.equal(selected.at(-1),'flags');
  aruCategoryScroll(body,'suggested');flush();assert.equal(selected.at(-1),'flags','hidden empty suggested category is not falsely selected');
  listeners.get('keydown')({type:'keydown',key:'Home'});body.scrollTop=0;listeners.get('scroll')();flush();assert.equal(selected.at(-1),'smileys_people');
  aruCategoryScroll(body,'animals_nature');off();assert.equal(frames.size,0);assert.equal(listeners.size,0);assert.equal(observer.disconnected,true);
}
for(const name of Object.keys(DIST))exercise(name);
console.log('PASS exact pinned picker distributions, idempotence, fail-closed unknown bytes, scroll anchor/observer, manual intent, last/empty categories, cleanup');
