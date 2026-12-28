import React, { useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  text: string;
  maxPx: number;
  minPx?: number;
  className?: string;
  /** Use a fixed allocation in a flex identity row instead of observing intrinsic text width. */
  fillAvailable?: boolean;
  /**
   * Shown right after the text, inside the same allocation, so badges stay
   * beside a short name instead of at the far end of a wide row. Its width is
   * kept out of the space the text may use.
   */
  suffix?: React.ReactNode;
}

const FitText: React.FC<FitTextProps> = ({ text, maxPx, minPx = 8, className, fillAvailable = false, suffix }) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const suffixRef = useRef<HTMLSpanElement>(null);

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
      const suffixWidth = suffixRef.current ? suffixRef.current.offsetWidth + 6 : 0;
      const available = Math.max(0, box.clientWidth - (fillAvailable ? 2 : 0) - suffixWidth);
      if (!available) return;
      const intrinsicWidth = () => {
        if (!fillAvailable) return el.scrollWidth;
        const range = document.createRange();
        range.selectNodeContents(el);
        return Math.max(el.scrollWidth, Math.ceil(range.getBoundingClientRect().width));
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
        }
      }
      if (fillAvailable) {
        // Keep the fixed flex allocation and never clip identity text, even
        // if a late webfont changes glyph widths after our fit measurement.
        // A label which fits remains one line; only an oversized label wraps.
        el.style.whiteSpace = 'normal';
        el.style.overflowWrap = 'anywhere';
      }
    };

    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    const onFontsLoaded = () => fit(true);
    if (fillAvailable && document.fonts) {
      void document.fonts.ready.then(onFontsLoaded);
      document.fonts.addEventListener('loadingdone', onFontsLoaded);
    }
    return () => {
      active = false;
      observer.disconnect();
      if (fillAvailable && document.fonts) document.fonts.removeEventListener('loadingdone', onFontsLoaded);
    };
  }, [text, maxPx, minPx, fillAvailable]);

  return (
    <span ref={boxRef} className={`${suffix ? 'flex items-end' : 'block'} min-w-0 max-w-full overflow-hidden${fillAvailable ? " flex-1" : ""}`}>
      <span ref={textRef} className={`inline-block whitespace-nowrap align-middle ${fillAvailable ? "max-w-full" : ""} ${suffix ? 'min-w-0' : ''} ${className ?? ''}`}>
        {text}
      </span>
      {suffix ? (
        <span ref={suffixRef} className="ml-1.5 inline-flex flex-shrink-0 items-center gap-1 self-center">
          {suffix}
        </span>
      ) : null}
    </span>
  );
};

export default FitText;
