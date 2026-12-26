import React, { useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  text: string;
  maxPx: number;
  minPx?: number;
  className?: string;
  /** Use a fixed allocation in a flex identity row instead of observing intrinsic text width. */
  fillAvailable?: boolean;
}

const FitText: React.FC<FitTextProps> = ({ text, maxPx, minPx = 8, className, fillAvailable = false }) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const el = textRef.current;
    if (!box || !el) return undefined;

    let lastWidth = 0;
    let active = true;
    const fit = (force = false) => {
      if (!active) return;
      if (fillAvailable) {
        const width = box.clientWidth;
        if (!width || (!force && lastWidth === width)) return;
        lastWidth = width;
        el.style.whiteSpace = 'nowrap';
        el.style.overflowWrap = '';
      }
      el.style.fontSize = `${maxPx}px`;
      const available = box.clientWidth;
      if (!available) return;
      const intrinsicWidth = () => {
        if (!fillAvailable) return el.scrollWidth;
        const range = document.createRange();
        range.selectNodeContents(el);
        return Math.ceil(range.getBoundingClientRect().width);
      };
      const needed = intrinsicWidth();
      if (needed > available) {
        let fitted = Math.max(minPx, Math.floor((maxPx * available) / needed));
        el.style.fontSize = `${fitted}px`;
        if (fillAvailable) {
          while (fitted > minPx && intrinsicWidth() > available) {
            fitted -= 1;
            el.style.fontSize = `${fitted}px`;
          }
          // At the minimum readable size, wrap unusually long identity text
          // rather than clipping it or resizing the surrounding header repeatedly.
          if (intrinsicWidth() > available) {
            el.style.whiteSpace = 'normal';
            el.style.overflowWrap = 'anywhere';
          }
        }
      }
    };

    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    if (fillAvailable && document.fonts) void document.fonts.ready.then(() => fit(true));
    return () => { active = false; observer.disconnect(); };
  }, [text, maxPx, minPx, fillAvailable]);

  return (
    <span ref={boxRef} className={`block min-w-0 max-w-full overflow-hidden${fillAvailable ? " flex-1" : ""}`}>
      <span ref={textRef} className={`inline-block whitespace-nowrap align-middle ${fillAvailable ? "max-w-full" : ""} ${className ?? ''}`}>
        {text}
      </span>
    </span>
  );
};

export default FitText;
