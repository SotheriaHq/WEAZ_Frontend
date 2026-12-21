import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useScrollLock } from '../useScrollLock';

function Lock({ enabled, markModal }: { enabled: boolean; markModal: boolean }) {
  useScrollLock(enabled, markModal);
  return null;
}

describe('document scroll locks', () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    document.body.classList.remove('modal-open');
    document.documentElement.classList.remove('modal-open');
  });

  it('restores the original scroll state after overlapping viewport dialogs close out of order', () => {
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'scroll';
    const view = (first: boolean, second: boolean) => <><Lock enabled={first} markModal={false} /><Lock enabled={second} markModal={false} /></>;
    const { rerender } = render(view(true, false));
    rerender(view(true, true));
    rerender(view(false, true));
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');
    rerender(view(false, false));
    expect(document.body.style.overflow).toBe('auto');
    expect(document.documentElement.style.overflow).toBe('scroll');
  });

  it('releases overlapping locks on route unmount and preserves preexisting classes', () => {
    document.body.classList.add('modal-open');
    const { unmount } = render(<><Lock enabled markModal={true} /><Lock enabled markModal={false} /></>);
    expect(document.documentElement.classList.contains('modal-open')).toBe(true);
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
    expect(document.body.classList.contains('modal-open')).toBe(true);
    expect(document.documentElement.classList.contains('modal-open')).toBe(false);
  });
});
