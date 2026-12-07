import React, { useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  text: string;
  maxPx: number;
  minPx?: number;
  className?: string;
}

const FitText: React.FC<FitTextProps> = ({ text, maxPx, minPx = 8, className }) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const el = textRef.current;
    if (!box || !el) return undefined;

    const fit = () => {
      el.style.fontSize = `${maxPx}px`;
      const available = box.clientWidth;
      if (!available) return;
      const needed = el.scrollWidth;
      if (needed > available) {
        el.style.fontSize = `${Math.max(minPx, Math.floor((maxPx * available) / needed))}px`;
      }
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text, maxPx, minPx]);

  return (
    <span ref={boxRef} className="block min-w-0 max-w-full overflow-hidden">
      <span ref={textRef} className={`inline-block whitespace-nowrap align-middle ${className ?? ''}`}>
        {text}
      </span>
    </span>
  );
};

export default FitText;
