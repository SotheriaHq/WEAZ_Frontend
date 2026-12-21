import { useEffect, useRef } from 'react';

export function useScrollLock(isLocked: boolean): void {
    const originalStyleRef = useRef<string | null>(null);
    const originalScrollY = useRef<number>(0);

    useEffect(() => {
        if (!isLocked) {
            return;
        }

        originalStyleRef.current = document.body.style.overflow;
        originalScrollY.current = window.scrollY;

        document.body.classList.add('modal-open');
        document.documentElement.classList.add('modal-open');
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';

        return () => {
            document.body.classList.remove('modal-open');
            document.documentElement.classList.remove('modal-open');

            if (originalStyleRef.current !== null) {
                document.body.style.overflow = originalStyleRef.current;
                document.documentElement.style.overflow = '';
            } else {
                document.body.style.overflow = '';
                document.documentElement.style.overflow = '';
            }

            // Optional: Restore scroll position if needed
            // This prevents jump when closing modal
            // window.scrollTo(0, originalScrollY.current);
        };
    }, [isLocked]);
}
