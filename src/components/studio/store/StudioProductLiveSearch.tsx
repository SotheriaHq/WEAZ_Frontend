import { useEffect, useId, useRef, useState } from 'react';

export type StoreSearchResult = { id:string; title:string; status:string; action:string; destination:string };
export type StoreSearchPage = { items:StoreSearchResult[]; more:boolean };
export type StoreLiveSearch = {
  scopeKey:string;
  search:(query:string, filters:Record<string,string>, signal:AbortSignal)=>Promise<StoreSearchPage>;
  onSelect:(result:StoreSearchResult)=>void;
};

export default function StudioProductLiveSearch({id,query,filters,live,onChange,onApply}:{
  id:string;query:string;filters:Record<string,string>;live:StoreLiveSearch;
  onChange:(value:string)=>void;onApply:()=>void;
}){
  const listId=useId();const resultArea=useRef<HTMLDivElement>(null);
  const term=query.trim();
  const filterKey=JSON.stringify(filters);
  const requestKey=JSON.stringify([live.scopeKey,term,filterKey]);
  const [state,setState]=useState<{key:string;page?:StoreSearchPage;error?:boolean}|null>(null);
  const [highlight,setHighlight]=useState(-1);
  const [dismissed,setDismissed]=useState<string|null>(null);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    setHighlight(-1);
    if(!term)return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>{
      void live.search(term,JSON.parse(filterKey),controller.signal)
        .then(page=>{if(!controller.signal.aborted)setState({key:requestKey,page});})
        .catch(()=>{if(!controller.signal.aborted)setState({key:requestKey,error:true});});
    },250);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[term,filterKey,requestKey,live.search,retry]);
  const current=state?.key===requestKey?state:null;
  const items=current?.page?.items??[];
  const expanded=Boolean(term)&&dismissed!==requestKey;
  const select=(result:StoreSearchResult)=>{if(expanded&&current?.page?.items.includes(result))live.onSelect(result);};
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-2 block text-sm font-bold text-[color:var(--wiez-text-primary)]">Search</label>
    <input id={id} type="search" role="combobox" value={query} aria-autocomplete="list" aria-expanded={expanded} aria-controls={listId}
      aria-activedescendant={expanded&&highlight>=0&&items[highlight]?`${listId}-${highlight}`:undefined}
      onChange={event=>{setHighlight(-1);setDismissed(null);onChange(event.target.value);}}
      onKeyDown={event=>{
        if(event.nativeEvent.isComposing)return;
        if(event.key==='Escape'&&expanded){event.preventDefault();event.stopPropagation();setDismissed(requestKey);setHighlight(-1);return;}
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          if(!term)return;event.preventDefault();setDismissed(null);
          if(items.length){const next=event.key==='ArrowDown'?(highlight+1)%items.length:highlight<=0?items.length-1:highlight-1;
            setHighlight(next);const item=document.getElementById(`${listId}-${next}`);const area=resultArea.current;if(item&&area){const row=item.getBoundingClientRect(),frame=area.getBoundingClientRect();if(row.top<frame.top)area.scrollTop+=row.top-frame.top;else if(row.bottom>frame.bottom)area.scrollTop+=row.bottom-frame.bottom;}}
        }
        if(event.key==='Enter'){
          event.preventDefault();
          if(expanded&&highlight>=0&&items[highlight])select(items[highlight]);else onApply();
        }
      }}
      className="min-h-11 w-full rounded-xl border border-gray-300 bg-transparent px-3 text-base text-[color:var(--wiez-text-primary)] focus-visible:outline focus-visible:outline-2 dark:border-white/20"/>
    {/* The stationary, independently scrolling area keeps the filter controls in place while results change. */}
    <div ref={resultArea} className="mt-2 h-36 min-w-0 overflow-y-auto overscroll-contain rounded-xl border border-gray-200 dark:border-white/15" data-testid="studio-live-search-results">
      <ul id={listId} role="listbox" aria-label="Matching store products" aria-busy={expanded&&!current} hidden={!expanded||!items.length} className="divide-y divide-gray-200 dark:divide-white/10">
        {items.map((item,index)=><li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={highlight===index}
          onMouseDown={event=>event.preventDefault()} onClick={()=>select(item)} onPointerMove={()=>setHighlight(index)}
          className={`min-h-11 cursor-pointer px-3 py-2 [overflow-wrap:anywhere] ${highlight===index?'bg-primary/10':'hover:bg-black/5 dark:hover:bg-white/10'}`}>
          <span className="block text-sm font-semibold text-theme">{item.title}</span><span className="block text-xs text-theme-secondary">{item.status} · {item.action}</span>
        </li>)}
      </ul>
      {!expanded?<p className="p-3 text-sm text-theme-secondary">Type a product name to see matching results.</p>:
        !current?<p role="status" className="p-3 text-sm text-theme-secondary">Searching products…</p>:
        current.error?<div className="p-3 text-sm text-theme-secondary"><p role="status">Search unavailable. Filters are unchanged.</p><button type="button" className="min-h-11 font-semibold text-primary" onClick={()=>{setState(null);setRetry(v=>v+1);}}>Retry search</button></div>:
        !items.length?<p role="status" className="p-3 text-sm text-theme-secondary">{current.page?.more?'No matching products in this preview. Use Show results to continue.':'No matching products.'}</p>:
        <p role="status" className="px-3 py-1 text-xs text-theme-secondary">{current.page?.more?'More products may be available through Show results.':'Matching products'}</p>}
    </div>
  </div>;
}
