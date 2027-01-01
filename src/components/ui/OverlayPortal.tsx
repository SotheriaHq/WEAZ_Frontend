import React, { createContext, useContext, useInsertionEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export const OverlayIsolationScope = createContext<string | null>(null);

interface OverlayPortalProps {
  children: React.ReactNode;
  rootId?: string;
  isolationScope?: string;
}

const containerOrder = new WeakMap<Element, number>();
let containerSequence = 0;

const createContainer = () => {
  if (typeof document === 'undefined') return null;
  const element = document.createElement('div');
  containerSequence += 1;
  containerOrder.set(element, containerSequence);
  return element;
};

const attachContainer = (root: HTMLElement, element: HTMLElement) => {
  const order = containerOrder.get(element) ?? 0;
  const newer = Array.from(root.children).find(
    (sibling) => (containerOrder.get(sibling) ?? 0) > order,
  );
  root.insertBefore(element, newer ?? null);
};

export const OverlayPortal: React.FC<OverlayPortalProps> = ({ children, rootId = 'overlay-root', isolationScope }) => {
  const [containerEl] = useState(createContainer);
  const inheritedScope = useContext(OverlayIsolationScope);
  const scope = isolationScope ?? inheritedScope;

  useInsertionEffect(() => {
    if (!containerEl) return;
    containerEl.dataset.overlayPortal = 'true';
    if (scope) containerEl.dataset.overlayIsolationScope = scope;
    else delete containerEl.dataset.overlayIsolationScope;
    attachContainer(document.getElementById(rootId) ?? document.body, containerEl);
    return () => containerEl.remove();
  }, [containerEl, rootId, scope]);

  return containerEl ? createPortal(children, containerEl) : null;
};
