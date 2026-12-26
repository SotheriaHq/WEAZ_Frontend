import { useEffect, useId, useRef, useState } from 'react';
import SearchField from '@/components/SearchField';
import type { StoreProduct } from '@/components/designs/StoreProductCard';

export type StoreSuggestionStatus='loading'|'ready'|'error';
export default function CatalogStoreSearchInput({value,onChange,items,status,onSelect,onRetry,compact=false,more=false}:{
  value:string;onChange:(value:string)=>void;items:StoreProduct[];status:StoreSuggestionStatus;onSelect:(item:StoreProduct)=>void;onRetry:()=>void;compact?:boolean;more?:boolean;
}){
  const listId=useId();const root=useRef<HTMLDivElement>(null);const popup=useRef<HTMLDivElement>(null);const [open,setOpen]=useState(false);const [activeId,setActiveId]=useState<string|null>(null);
  const visible=open&&Boolean(value.trim());
  const options=status==='ready'?items:[];
  const active=options.findIndex(item=>item.id===activeId);
  useEffect(()=>{setActiveId(null);},[value,status]);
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
    {visible&&<div ref={popup} className="absolute inset-x-0 top-full z-[100] mt-1 max-h-52 min-w-0 overflow-y-auto overscroll-contain rounded-xl border border-theme bg-[color:var(--surface-base)] shadow-lg" data-testid="catalog-store-suggestions">
      <ul id={listId} role="listbox" aria-label="Matching store products" aria-busy={status==='loading'} className="divide-y divide-gray-200 dark:divide-white/10">
        {options.map((item,index)=><li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={active===index} onMouseDown={event=>event.preventDefault()} onClick={()=>select(item)} onPointerMove={()=>setActiveId(item.id)} className={`min-h-11 cursor-pointer px-3 py-2 text-sm font-semibold [overflow-wrap:anywhere] ${active===index?'bg-primary/10':'hover:bg-black/5 dark:hover:bg-white/10'}`}>{item.name}</li>)}
      </ul>
      <p role="status" className="px-3 py-2 text-xs text-theme-secondary">{status==='loading'?'Searching products…':status==='error'?'Search unavailable.':options.length?more?'More products may be available in store results.':'Matching products':'No matching products in loaded results.'}</p>
      {status==='error'&&<button type="button" className="min-h-11 px-3 text-sm font-semibold text-primary" onClick={onRetry}>Retry search</button>}
    </div>}
  </div>;
}
