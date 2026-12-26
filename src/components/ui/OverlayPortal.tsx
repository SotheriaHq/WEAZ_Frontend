import React, { useInsertionEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface OverlayPortalProps {
  children: React.ReactNode;
  rootId?: string;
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

export const OverlayPortal: React.FC<OverlayPortalProps> = ({ children, rootId = 'overlay-root' }) => {
  const [containerEl] = useState(createContainer);

  useInsertionEffect(() => {
    if (!containerEl) return;
    attachContainer(document.getElementById(rootId) ?? document.body, containerEl);
    return () => containerEl.remove();
  }, [containerEl, rootId]);

  return containerEl ? createPortal(children, containerEl) : null;
};
