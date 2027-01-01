import { afterEach, describe, expect, it, vi } from 'vitest';
import { restoreLayerScrollAfterContent } from './productLayerScroll';

function fixture() {
  const pane=document.createElement('div');document.body.appendChild(pane);
  let height=1000;
  Object.defineProperties(pane,{scrollHeight:{get:()=>height},clientHeight:{get:()=>200}});
  return {pane, resize:(next:number)=>{height=next;}};
}
afterEach(()=>{vi.useRealTimers();document.body.replaceChildren();});
describe('settled product-layer scroll restoration',()=>{
  it('ignores even tall skeleton, re-applies after late reflow, and settles without stealing subsequent user scroll',()=>{
    vi.useFakeTimers({toFake:['requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','performance']});
    const {pane,resize}=fixture();let ready=false;
    const stop=restoreLayerScrollAfterContent(pane,347,()=>ready);
    vi.advanceTimersByTime(180);expect(pane.scrollTop).toBe(0);
    ready=true;vi.advanceTimersByTime(100);expect(pane.scrollTop).toBe(347);
    resize(1200);pane.scrollTop=294;vi.advanceTimersByTime(150);expect(pane.scrollTop).toBe(347);
    vi.advanceTimersByTime(550);pane.scrollTop=188;vi.advanceTimersByTime(200);expect(pane.scrollTop).toBe(188);
    stop();
  });
  it('does not steal wheel or keyboard input before delayed content is ready',()=>{
    vi.useFakeTimers({toFake:['requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','performance']});
    const {pane}=fixture();let ready=false;
    const stop=restoreLayerScrollAfterContent(pane,347,()=>ready);
    pane.dispatchEvent(new WheelEvent('wheel'));pane.scrollTop=72;ready=true;
    vi.advanceTimersByTime(5500);expect(pane.scrollTop).toBe(72);stop();
    ready=false;const stop2=restoreLayerScrollAfterContent(pane,347,()=>ready);
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab'}));pane.scrollTop=13;ready=true;
    vi.advanceTimersByTime(5500);expect(pane.scrollTop).toBe(13);stop2();
  });
});
