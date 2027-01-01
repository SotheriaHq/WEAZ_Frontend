import { useLayoutEffect } from 'react';

type Saved = { inert: boolean; ariaHidden: string | null };
/** Isolate all persistent document siblings, not just the routed listing.
 * The layer and portals rendered by descendants share the explicit scope.
 * Restore all prior values, and allow later descendant portals immediately. */
export function isolateProductLayerDocument(scope: string) {
  const saved = new Map<HTMLElement, Saved>();
  const lastFocus = new Map<HTMLElement, HTMLElement>();
  let activePortal: HTMLElement | undefined;
  let restoreFrame = 0;
  const remember = (event: FocusEvent) => { if (event.target instanceof HTMLElement) { const portal = event.target.closest<HTMLElement>('[data-overlay-portal]'); if (portal) lastFocus.set(portal, event.target); } };
  document.addEventListener('focusin', remember);
  const restore = (node: HTMLElement, previous: Saved) => {
    node.inert = previous.inert;
    if (previous.ariaHidden === null) node.removeAttribute('aria-hidden');
    else node.setAttribute('aria-hidden', previous.ariaHidden);
  };
  const update = () => {
    const scoped = Array.from(document.querySelectorAll<HTMLElement>('[data-overlay-isolation-scope]')).filter(node => node.dataset.overlayIsolationScope === scope);
    if (!scoped.length) return;
    // A later modal (including MFA/subscription security prompts and nested
    // measurements) takes precedence. The previous canvas is isolated too.
    const portals = Array.from(document.querySelectorAll<HTMLElement>('[data-overlay-portal]'));
    const root = scoped[0];
    const top = portals.filter(node => node !== root && Boolean(root.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) && node.querySelector('[role="dialog"][aria-modal="true"]')).at(-1);
    const allowed = top ? [top] : scoped;
    const nextPortal = top ?? root;
    const previousPortal = activePortal;
    activePortal = nextPortal;
    if (previousPortal && document.activeElement instanceof HTMLElement && previousPortal.contains(document.activeElement)) lastFocus.set(previousPortal, document.activeElement);
    const shouldIsolate = new Set<HTMLElement>();
    function walk(node: Element) {
      if (!(node instanceof HTMLElement) || ['SCRIPT', 'STYLE', 'LINK', 'META'].includes(node.tagName)) return;
      if (allowed.includes(node)) return;
      if (allowed.some(overlay => node.contains(overlay))) {
        Array.from(node.children).forEach(walk);
        return;
      }
      shouldIsolate.add(node);
    }
    Array.from(document.body.children).forEach(walk);
    for (const [node, previous] of saved) {
      if (!shouldIsolate.has(node)) { restore(node, previous); saved.delete(node); }
    }
    for (const node of shouldIsolate) {
      if (!saved.has(node)) saved.set(node, { inert: node.inert, ariaHidden: node.getAttribute('aria-hidden') });
      node.inert = true;
      node.setAttribute('aria-hidden', 'true');
    }
    if (previousPortal && previousPortal !== nextPortal && !previousPortal.isConnected) {
      cancelAnimationFrame(restoreFrame);
      const target = lastFocus.get(nextPortal);
      restoreFrame = requestAnimationFrame(() => { if (target?.isConnected && (!document.activeElement || document.activeElement === document.body)) target.focus({ preventScroll: true }); });
    }
  };
  update();
  const observer = new MutationObserver(update);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => { observer.disconnect(); cancelAnimationFrame(restoreFrame); document.removeEventListener('focusin', remember); for (const [node, previous] of saved) restore(node, previous); saved.clear(); };
}

export function useProductLayerIsolation(active: boolean, scope: string) {
  useLayoutEffect(() => {
    if (active) return isolateProductLayerDocument(scope);
  }, [active, scope]);
}
