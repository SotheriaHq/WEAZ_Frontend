import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Tabs from './Tabs';

const tabs=['All','Up Next','Active'];
const rect=(left:number,right:number)=>({left,right,width:right-left,top:100,bottom:140,height:40,x:left,y:100,toJSON:()=>({})}) as DOMRect;
describe('shared tab rail never moves vertical ancestors',()=>{
  it('reveals only offscreen horizontal tabs without scrollIntoView and keeps an already-visible tab stationary',()=>{
    const scrollIntoView=vi.fn();
    const original=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype,'scrollIntoView',{value:scrollIntoView,configurable:true});
    try {
      const {rerender}=render(<Tabs tabs={tabs} activeTab="All" onTabChange={()=>{}}/>);
      const nav=screen.getByRole('tablist');
      const all=screen.getByRole('tab',{name:'All'});
      const next=screen.getByRole('tab',{name:'Up Next'});
      const active=screen.getByRole('tab',{name:'Active'});
      vi.spyOn(nav,'getBoundingClientRect').mockReturnValue(rect(0,150));
      vi.spyOn(all,'getBoundingClientRect').mockReturnValue(rect(0,50));
      vi.spyOn(next,'getBoundingClientRect').mockReturnValue(rect(50,110));
      vi.spyOn(active,'getBoundingClientRect').mockReturnValue(rect(110,180));
      rerender(<Tabs tabs={tabs} activeTab="Up Next" onTabChange={()=>{}}/>);
      expect(nav.scrollLeft).toBe(0);
      rerender(<Tabs tabs={tabs} activeTab="Active" onTabChange={()=>{}}/>);
      expect(nav.scrollLeft).toBe(30);
      expect(screen.getByRole('tab',{selected:true})).toBe(active);
      expect(scrollIntoView).not.toHaveBeenCalled();
      vi.spyOn(all,'getBoundingClientRect').mockReturnValue(rect(-30,20));
      rerender(<Tabs tabs={tabs} activeTab="All" onTabChange={()=>{}}/>);
      expect(nav.scrollLeft).toBe(0);
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      if(original)Object.defineProperty(HTMLElement.prototype,'scrollIntoView',original);
      else Reflect.deleteProperty(HTMLElement.prototype,'scrollIntoView');
      vi.restoreAllMocks();
    }
  });
});
