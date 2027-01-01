import { describe, it, expect } from 'vitest';
import { isolateProductLayerDocument } from './productLayerIsolation';
import { restoreLayerScrollAfterContent, retryLayerFocus } from './productLayerScroll';
import { waitFor } from '@testing-library/react';
describe('whole-document product layer isolation', () => {
  it('isolates persistent shell and unrelated portals, then gives a later modal priority and restores exact attributes', async () => {
    const shell = document.createElement('div'), overlayRoot = document.createElement('div'), layer = document.createElement('div'), unrelated = document.createElement('div');
    shell.setAttribute('aria-hidden','false'); layer.dataset.overlayPortal = 'true'; layer.dataset.overlayIsolationScope = 'product-layer';
    unrelated.dataset.overlayPortal = 'true';
    overlayRoot.append(unrelated,layer); document.body.append(shell,overlayRoot);
    const restore = isolateProductLayerDocument('product-layer');
    expect(shell.inert).toBe(true); expect(shell.getAttribute('aria-hidden')).toBe('true'); expect(unrelated.inert).toBe(true);
    const child = document.createElement('div'); child.dataset.overlayPortal = 'true'; child.dataset.overlayIsolationScope = 'product-layer';
    child.innerHTML = '<div role="dialog" aria-modal="true">Nested measurements</div>';
    overlayRoot.append(child);
    await waitFor(() => expect(layer.inert).toBe(true)); expect(child.getAttribute('aria-hidden')).toBeNull();
    child.remove();
    await waitFor(() => expect(layer.getAttribute('aria-hidden')).toBeNull());
    restore(); expect(shell.getAttribute('aria-hidden')).toBe('false'); expect(unrelated.getAttribute('aria-hidden')).toBeNull();
    shell.remove(); overlayRoot.remove();
  });
});
describe('layer history scroll after content', () => {
  it('waits for real content height and stops on user intent', async () => {
    const panel = document.createElement('div'); document.body.append(panel);
    let height = 950, ready = false;
    Object.defineProperty(panel,'scrollHeight',{get:()=>height}); Object.defineProperty(panel,'clientHeight',{get:()=>200});
    const stop = restoreLayerScrollAfterContent(panel,400,()=>ready);
    await new Promise(resolve=>setTimeout(resolve,40)); expect(panel.scrollTop).toBe(0);
    ready=true; await waitFor(()=>expect(panel.scrollTop).toBe(400)); stop();
    panel.scrollTop=0; height=250;
    const cancel = restoreLayerScrollAfterContent(panel,500); panel.dispatchEvent(new Event('wheel')); height=1000;
    await new Promise(resolve=>setTimeout(resolve,70)); expect(panel.scrollTop).toBe(0); cancel(); panel.remove();
  });
  it('does not steal focus after intentional pointer, keyboard or focus changes while content is delayed', async () => {
    for(const intent of ['pointerdown','keydown','focusin']){
      const trigger=document.createElement('button'), target=document.createElement('button');
      document.body.append(trigger,target);trigger.focus();
      let ready=false, calls=0;
      const stop=retryLayerFocus(()=>{calls++;target.focus();return true;},()=>ready,focused=>focused===document.body||focused===trigger);
      if(intent==='focusin'){const other=document.createElement('input');document.body.append(other);other.focus();}
      else document.dispatchEvent(new Event(intent));
      ready=true; await new Promise(resolve=>setTimeout(resolve,50));
      expect(calls).toBe(0);stop();trigger.remove();target.remove();
      document.querySelectorAll('body > input').forEach(el=>el.remove());
    }
  });
});
