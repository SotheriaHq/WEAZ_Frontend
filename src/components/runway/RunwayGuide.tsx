import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { hasSeenTour, markTourSeen } from '@/utils/tourPreferences';
import { claimRunwayGuide, hasCurrentRunwaySession } from '@/api/RunwayGuideApi';
import { useAuth } from '@/context/AuthContext';

const KEY = 'wiez_tour_runway_web';
const seenThisSession = new Set<string>();
const steps = [
  { target: '.desktop-runway-stage-controls', title: 'Explore looks', body: 'Scroll or swipe up and down to move between looks, or use the up and down buttons on the photo. Use the left and right arrows to browse photos within a look.' },
  { target: '.desktop-runway-comment-composer', title: 'Join the conversation', body: 'Read comments in the details panel and write a comment without leaving the look. Comments scroll independently.' },
  { target: '.desktop-runway-primary-actions button[aria-label="Message Brand"]', title: 'Connect with a brand', body: 'Message Brand opens your existing conversation or lets you write a new one. Use Bag It when the look is available to order.' },
] as const;

type Rect = { top:number;left:number;width:number;height:number };

export default function RunwayGuide({actorId, auto, children}: {actorId?: string | null; auto:boolean; children:ReactNode}) {
  const actor = actorId || 'guest';
  const { loading, restoring, sessionUnconfirmed } = useAuth();
  const authReady = !loading && !restoring && !sessionUnconfirmed;
  const panelId = useId();
  const controls = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [step, setStep] = useState<number|null>(null);
  const [rect, setRect] = useState<Rect|null>(null);
  const open = step !== null;
  useEffect(() => {
    if (!auto || !authReady) { setStep(null); return; }
    let active = true;
    if (!actorId) {
      // Do not show the guest tour while a signed-in profile is hydrating.
      if (!hasCurrentRunwaySession() && !hasSeenTour(KEY, actor) && !seenThisSession.has(actor)) {
        seenThisSession.add(actor);
        markTourSeen(KEY, actor);
        setStep(0);
      }
    } else {
      void claimRunwayGuide(actorId).then(result => {
        if (!active || !result) return;
        const alreadySeenHere = hasSeenTour(KEY, actor) || seenThisSession.has(actor);
        seenThisSession.add(actor);
        // Migrate only an existing per-actor marker; guest is unrelated.
        markTourSeen(KEY, actor);
        if (result.claimed && !alreadySeenHere) setStep(0);
      });
    }
    return () => { active = false; };
  }, [actor, actorId, auto, authReady]);
  const close = () => { markTourSeen(KEY,actor); setStep(null); };
  useLayoutEffect(() => {
    if (step === null) return;
    const root = controls.current?.closest('.desktop-runway-stage');
    if (!root) return;
    const measure = () => {
      const target = root.querySelector(steps[step].target);
      const r = target?.getBoundingClientRect();
      setRect(previous => {
        const next = r && r.width > 0 && r.height > 0 ? {top:r.top,left:r.left,width:r.width,height:r.height} : null;
        return previous && next && previous.top===next.top && previous.left===next.left && previous.width===next.width && previous.height===next.height ? previous : next;
      });
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(root,{childList:true,subtree:true});
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(root);
    window.addEventListener('resize',measure);
    window.addEventListener('scroll',measure,true);
    return () => { observer.disconnect(); resize?.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true); };
  },[step]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({preventScroll:true});
    const onKeyDown = (event:KeyboardEvent) => { if(event.key==='Escape' && !document.querySelector('dialog[open]')) {event.preventDefault();setStep(null);} };
    window.addEventListener('keydown',onKeyDown);
    return () => {window.removeEventListener('keydown',onKeyDown); if(panel.current?.contains(document.activeElement) || document.activeElement===document.body) (previous?.isConnected && previous!==document.body ? previous : controls.current?.querySelector<HTMLButtonElement>('button:not([aria-disabled=true])'))?.focus({preventScroll:true});};
  },[open]);
  const vw = typeof window === 'undefined' ? 360 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const width = Math.max(1,Math.min(340,vw-24));
  const left = rect ? Math.max(12,Math.min(rect.left + rect.width/2-width/2,vw-width-12)) : 12;
  const roomBelow = rect ? vh-(rect.top+rect.height) : 0;
  const roomAbove = rect?.top ?? 0;
  const below = roomBelow>=220 || roomBelow>roomAbove;
  const top = rect && below ? Math.max(12,Math.min(vh-112,rect.top+rect.height+12)) : undefined;
  const bottom = rect && !below ? Math.max(12,Math.min(vh-112,vh-rect.top+12)) : rect ? undefined : 12;
  return <>
    <div ref={controls} className="desktop-runway-stage-controls">{children}</div>
    {step !== null ? <OverlayPortal>
      <div className="desktop-runway-guide-overlay">
        {rect ? <div aria-hidden="true" className="desktop-runway-guide-spotlight" style={{top:rect.top-4,left:rect.left-4,width:rect.width+8,height:rect.height+8}}/> : null}
        <section ref={panel} tabIndex={-1} id={panelId} className="desktop-runway-guide" aria-label="Runway guide" style={{left,width,top,bottom,maxHeight:top!==undefined?Math.max(100,vh-top-12):bottom!==undefined?Math.max(100,vh-bottom-12):undefined}}>
          <div aria-live="polite"><strong>{step+1}/3 · {steps[step].title}</strong><p>{steps[step].body}</p></div>
          <div className="desktop-runway-guide-actions">
            {/* Skip tour on every step, as the product and co-creation tours have. */}
            {step < steps.length-1 ? <button type="button" className="desktop-runway-guide-skip" onClick={close}>Skip tour</button> : null}
            {step > 0 ? <button type="button" onClick={()=>setStep(step-1)}>Back</button> : null}
            {step < steps.length-1 ? <button type="button" onClick={()=>setStep(step+1)}>Next</button> : <button type="button" onClick={close}>Done</button>}
          </div>
        </section>
      </div>
    </OverlayPortal> : null}
  </>;
}
