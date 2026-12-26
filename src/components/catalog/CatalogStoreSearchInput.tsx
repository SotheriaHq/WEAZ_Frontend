import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import SearchField from '@/components/SearchField';
import type { StoreProduct } from '@/components/designs/StoreProductCard';

export type StoreSuggestionStatus='loading'|'ready'|'error';
export default function CatalogStoreSearchInput({value,onChange,items,status,onSelect,onRetry,compact=false,more=false}:{
  value:string;onChange:(value:string)=>void;items:StoreProduct[];status:StoreSuggestionStatus;onSelect:(item:StoreProduct)=>void;onRetry:()=>void;compact?:boolean;more?:boolean;
}){
  const listId=useId();const root=useRef<HTMLDivElement>(null);const popup=useRef<HTMLDivElement>(null);const [open,setOpen]=useState(false);const [activeId,setActiveId]=useState<string|null>(null);
  const visible=open&&Boolean(value.trim());
  const [position,setPosition]=useState({above:false,maxHeight:208});
  const options=status==='ready'?items:[];
  const active=options.findIndex(item=>item.id===activeId);
  useLayoutEffect(()=>{
    if(!visible)return;
    const measure=()=>{
      const element=root.current;if(!element)return;
      const anchor=element.getBoundingClientRect();
      const viewport=window.visualViewport;
      const top=viewport?.offsetTop??0;
      let bottom=top+(viewport?.height??window.innerHeight);
      // The mobile Island is a fixed primary navigation surface; the dropdown
      // remains locally stacked and must fit above it, not compete for z-index.
      for(const nav of document.querySelectorAll<HTMLElement>('nav[aria-label="Primary navigation"]')){
        const rect=nav.getBoundingClientRect();
        if(rect.width>0&&rect.height>0&&rect.top>top+(bottom-top)*.5&&rect.bottom>bottom-40&&rect.right>anchor.left&&rect.left<anchor.right){
          bottom=Math.min(bottom,rect.top-4);
        }
      }
      const below=Math.max(0,bottom-anchor.bottom-4);
      const above=Math.max(0,anchor.top-top-68);
      const flip=below<208&&above>below;
      const maxHeight=Math.max(32,Math.floor(Math.min(208,flip?above:below)));
      setPosition(previous=>previous.above===flip&&previous.maxHeight===maxHeight?previous:{above:flip,maxHeight});
    };
    measure();
    window.addEventListener('resize',measure);
    window.addEventListener('scroll',measure,true);
    window.visualViewport?.addEventListener('resize',measure);
    window.visualViewport?.addEventListener('scroll',measure);
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);if(root.current)observer?.observe(root.current);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true);window.visualViewport?.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('scroll',measure);};
  },[visible]);
  useEffect(()=>{const close=(event:MouseEvent)=>{if(root.current&&!root.current.contains(event.target as Node)){setOpen(false);setActiveId(null);}};document.addEventListener('mousedown',close);return()=>document.removeEventListener('mousedown',close);},[]);
  const change=(next:string)=>{onChange(next);setOpen(true);setActiveId(null);};
  const select=(item:StoreProduct)=>{if(!visible||!options.includes(item))return;setOpen(false);setActiveId(null);onSelect(item);};
  const keys=(event:React.KeyboardEvent<HTMLInputElement>)=>{
    if(event.nativeEvent.isComposing)return;
    if(event.key==='Escape'&&visible){event.preventDefault();event.stopPropagation();setOpen(false);setActiveId(null);return;}
    if((event.key==='ArrowDown'||event.key==='ArrowUp')&&value.trim()){
      event.preventDefault();setOpen(true);if(options.length){const next=event.key==='ArrowDown'?(active+1)%options.length:active<=0?options.length-1:active-1;setActiveId(options[next].id);const item=document.getElementById(`${listId}-${next}`);const area=popup.current;if(item&&area){const row=item.getBoundingClientRect(),frame=area.getBoundingClientRect();if(row.top<frame.top)area.scrollTop+=row.top-frame.top;else if(row.bottom>frame.bottom)area.scrollTop+=row.bottom-frame.bottom;}}return;
    }
    if(event.key==='Enter'&&visible&&active>=0&&options[active]){event.preventDefault();select(options[active]);}
  };
  const descendant=visible&&active>=0&&options[active]?`${listId}-${active}`:undefined;
  return <div ref={root} className="relative min-w-0 w-full" data-testid="catalog-store-typeahead">
    {compact?<label className="grid gap-1 text-xs">Search this store<input type="search" role="combobox" value={value} onChange={event=>change(event.currentTarget.value)} onFocus={()=>setOpen(true)} onKeyDown={keys} aria-expanded={visible} aria-autocomplete="list" aria-controls={visible?listId:undefined} aria-activedescendant={descendant} className="min-h-11 min-w-0 rounded-md border bg-transparent p-2 text-sm" placeholder="Search products"/></label>:
      <SearchField value={value} onChange={change} onFocus={()=>setOpen(true)} onKeyDown={keys} submitOnEnter={false} placeholder="Search store..." showFilter={false} collapsible={false} ariaExpanded={visible} ariaAutocomplete="list" ariaControls={listId} ariaActiveDescendant={descendant} className="!max-w-none w-full shadow-md border-0 animate-in fade-in slide-in-from-left-2 duration-200 text-xs sm:text-sm"/>}
    {visible&&<div ref={popup} className={`absolute inset-x-0 z-[100] min-w-0 overflow-y-auto overscroll-contain isolate rounded-xl border border-theme bg-white text-gray-900 shadow-lg dark:bg-zinc-900 dark:text-zinc-100 ${position.above?'bottom-full mb-1':'top-full mt-1'}`} style={{maxHeight:position.maxHeight}} data-testid="catalog-store-suggestions">
      <ul id={listId} role="listbox" aria-label="Matching store products" aria-busy={status==='loading'} className="divide-y divide-gray-200 dark:divide-white/10">
        {options.map((item,index)=><li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={active===index} onMouseDown={event=>event.preventDefault()} onClick={()=>select(item)} onPointerMove={()=>setActiveId(item.id)} className={`min-h-11 cursor-pointer px-3 py-2 text-sm font-semibold [overflow-wrap:anywhere] ${active===index?'bg-primary/10':'hover:bg-black/5 dark:hover:bg-white/10'}`}>{item.name}</li>)}
      </ul>
      <p role="status" className="px-3 py-2 text-xs text-theme-secondary">{status==='loading'?'Searching products…':status==='error'?'Search unavailable.':options.length?more?'More products may be available in store results.':'Matching products':'No matching products in loaded results.'}</p>
      {status==='error'&&<button type="button" className="min-h-11 px-3 text-sm font-semibold text-primary" onClick={onRetry}>Retry search</button>}
    </div>}
  </div>;
}
