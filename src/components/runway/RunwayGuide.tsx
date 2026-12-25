import { useEffect, useId, useState, type ReactNode } from 'react';
import { hasSeenTour, markTourSeen } from '@/utils/tourPreferences';

const KEY = 'wiez_tour_runway_web';
const steps = [
  { title: 'Explore looks', body: 'Scroll or swipe up and down to move between looks. Use the left and right arrows to browse photos within a look.' },
  { title: 'Join the conversation', body: 'Read comments in the details panel and write a comment without leaving the look. Comments scroll independently.' },
  { title: 'Connect with a brand', body: 'Message Brand opens your existing conversation or lets you write a new one. Use Bag It when the look is available to order.' },
] as const;

export default function RunwayGuide({actorId, auto, children}: {actorId?: string | null; auto:boolean; children:ReactNode}) {
  // Existing preference storage holds only a scoped seen flag, no content, analytics or network calls.
  const actor = actorId || 'guest';
  const panelId = useId();
  const [step, setStep] = useState<number|null>(() => auto && !hasSeenTour(KEY, actor) ? 0 : null);
  const open = step !== null;
  useEffect(() => { if (open) markTourSeen(KEY,actor); },[actor,open]);
  const close = () => { markTourSeen(KEY,actor); setStep(null); };
  return <>
    <div className="desktop-runway-stage-controls">{children}<button type="button" aria-label="Runway help" title="Runway help" aria-expanded={open} aria-controls={panelId} onClick={()=>setStep(open ? null : 0)}>?</button></div>
    {step !== null ? <section id={panelId} className="desktop-runway-guide" aria-label="Runway guide">
      <div aria-live="polite"><strong>{step+1}/3 · {steps[step].title}</strong><p>{steps[step].body}</p></div>
      <div className="desktop-runway-guide-actions">
        {step > 0 ? <button type="button" onClick={()=>setStep(step-1)}>Back</button> : null}
        <button type="button" onClick={close}>{step===steps.length-1?'Done':'Skip'}</button>
        {step < steps.length-1 ? <button type="button" onClick={()=>setStep(step+1)}>Next</button> : null}
      </div>
    </section> : null}
  </>;
}
