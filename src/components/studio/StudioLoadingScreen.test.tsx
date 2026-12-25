import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudioLoadingScreen from './StudioLoadingScreen';
import { announceStudioReady, resetStudioReadySignal } from '@/utils/studioReadySignal';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/utils/studioNativeBridge', () => ({ postStudioNativeEvent: post }));
vi.mock('@/components/loaders/MuseLoader', () => ({
  MuseLoader: ({ label }: { label: string }) => <span role="status" aria-label={label} />,
}));

describe('embedded Studio overview first paint', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    resetStudioReadySignal();
    post.mockClear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    resetStudioReadySignal();
    vi.useRealTimers();
  });

  it.each(['/studio?surface=mobile-app', '/studio/?tab=overview&surface=mobile-app'])(
    'renders a non-private, asset-free loading grid immediately at %s while holding READY',
    path => {
      const { unmount } = render(<MemoryRouter initialEntries={[path]}><StudioLoadingScreen /></MemoryRouter>);
      const shell = screen.getByRole('status', { name: 'Loading dashboard' });
      expect(shell.className).toContain('var(--surface-primary)');
      expect(shell.querySelectorAll('.grid > div')).toHaveLength(8);
      expect(shell.querySelector('img, button, a, input')).toBeNull();
      expect(shell.textContent).toBe('');
      announceStudioReady();
      vi.advanceTimersByTime(500);
      expect(post).not.toHaveBeenCalled();
      unmount();
      vi.advanceTimersByTime(60);
      expect(post).toHaveBeenCalledExactlyOnceWith({ type: 'READY' });
    },
  );

  it.each(['/studio', '/studio?surface=mobile-app&tab=store', '/studio/store?surface=mobile-app'])(
    'preserves the existing loading presentation outside embedded overview: %s',
    path => {
      render(<MemoryRouter initialEntries={[path]}><StudioLoadingScreen /></MemoryRouter>);
      expect(screen.getByRole('status', { name: 'Loading Studio' })).toBeVisible();
      expect(screen.queryByRole('status', { name: 'Loading dashboard' })).toBeNull();
    },
  );
});
