import React, { useEffect, useRef, useState } from 'react';

const ScrollAssist: React.FC = () => {
  const [showUp, setShowUp] = useState(false);
  const [showDown, setShowDown] = useState(false);
  const tickingRef = useRef(false);

  useEffect(() => {
    const evaluate = () => {
      tickingRef.current = false;
      const viewport = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      const scrollY = window.scrollY;

      const longEnough = docHeight > viewport * 2.5;
      setShowUp(longEnough && scrollY > viewport * 0.75);
      // Wait until the shopper is browsing: at the top of the page the down
      // button sat over the first product card's wishlist heart on phones.
      setShowDown(longEnough && scrollY > viewport * 0.5 && scrollY + viewport < docHeight - viewport * 0.5);
    };

    const onScrollOrResize = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;
      window.requestAnimationFrame(evaluate);
    };

    evaluate();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  if (!showUp && !showDown) return null;

  const buttonClass =
    'wiez-lg-surface wiez-lg-regular wiez-lg-interactive flex h-9 w-9 items-center justify-center rounded-full text-sm opacity-80 transition-opacity hover:opacity-100 focus:outline-none focus-visible:opacity-100 md:h-10 md:w-10 md:text-base md:opacity-100';

  return (
    <div className="fixed bottom-36 right-3 z-[55] flex flex-col gap-2">
      {showUp ? (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={buttonClass}
          aria-label="Scroll to top"
          title="Back to top"
        >
          <span aria-hidden="true">⬆️</span>
        </button>
      ) : null}
      {showDown ? (
        <button
          type="button"
          onClick={() =>
            window.scrollTo({
              top: document.documentElement.scrollHeight,
              behavior: 'smooth',
            })
          }
          className={buttonClass}
          aria-label="Scroll to bottom"
          title="Jump to bottom"
        >
          <span aria-hidden="true">⬇️</span>
        </button>
      ) : null}
    </div>
  );
};

export default ScrollAssist;
