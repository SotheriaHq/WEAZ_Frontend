import { useCallback, useLayoutEffect, useRef } from 'react';

function findWizardScroller(wizardRoot: HTMLElement): Element | null {
  const { ownerDocument } = wizardRoot;
  const viewport = ownerDocument.defaultView;
  const documentScroller = ownerDocument.scrollingElement;

  if (viewport) {
    for (let node: HTMLElement | null = wizardRoot; node && node !== documentScroller; node = node.parentElement) {
      if (node !== ownerDocument.body && /^(auto|scroll|overlay)$/.test(viewport.getComputedStyle(node).overflowY)
        && (node.scrollHeight > node.clientHeight || node.scrollTop > 0)) {
        return node;
      }
    }
  }

  return documentScroller;
}

export function useSetupStepScrollReset(step: string) {
  const wizardRootRef = useRef<HTMLDivElement | null>(null);
  const pendingScroller = useRef<Element | null>(null);

  const queueStepScrollReset = useCallback(() => {
    // Find the owner while the outgoing step still occupies its actual height.
    const root = wizardRootRef.current;
    pendingScroller.current = root ? findWizardScroller(root) : null;
  }, []);

  useLayoutEffect(() => {
    // Initial entry and draft restoration do not queue a reset. On deliberate
    // step navigation reset only the old scroll owner, before painting the new step.
    const scroller = pendingScroller.current;
    pendingScroller.current = null;
    if (scroller?.isConnected) scroller.scrollTop = 0;
  }, [step]);

  return { wizardRootRef, queueStepScrollReset };
}
