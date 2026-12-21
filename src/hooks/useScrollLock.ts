import { useEffect } from 'react';

let ownerCount = 0;
let classOwnerCount = 0;
let restoreOverflow: (() => void) | undefined;
let restoreModalClass: (() => void) | undefined;

function acquireDocumentScrollLock(markModal: boolean): () => void {
  const { body, documentElement: root } = document;
  if (ownerCount++ === 0) {
    const bodyOverflow = body.style.overflow;
    const rootOverflow = root.style.overflow;
    body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';
    restoreOverflow = () => {
      body.style.overflow = bodyOverflow;
      root.style.overflow = rootOverflow;
    };
  }

  if (markModal && classOwnerCount++ === 0) {
    const bodyHadClass = body.classList.contains('modal-open');
    const rootHadClass = root.classList.contains('modal-open');
    body.classList.add('modal-open');
    root.classList.add('modal-open');
    restoreModalClass = () => {
      body.classList.toggle('modal-open', bodyHadClass);
      root.classList.toggle('modal-open', rootHadClass);
    };
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (markModal && --classOwnerCount === 0) {
      restoreModalClass?.();
      restoreModalClass = undefined;
    }
    if (--ownerCount === 0) {
      restoreOverflow?.();
      restoreOverflow = undefined;
    }
  };
}

export function useScrollLock(isLocked: boolean, markModal = true): void {
  useEffect(() => {
    if (isLocked) return acquireDocumentScrollLock(markModal);
  }, [isLocked, markModal]);
}
