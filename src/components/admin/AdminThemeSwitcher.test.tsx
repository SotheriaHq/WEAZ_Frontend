import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminThemeSwitcher from './AdminThemeSwitcher';

const { setTheme } = vi.hoisted(() => ({ setTheme: vi.fn() }));
vi.mock('@/hooks/useSyncedThemePreference', async () => {
  const { useState } = await import('react');
  return {
    useSyncedThemePreference: () => {
      const [themePreference, setPreference] = useState<'light'|'dark'|'system'>('light');
      return { themePreference, setThemePreference: async (value: 'light'|'dark'|'system') => {
        setTheme(value); setPreference(value);
      } };
    },
  };
});

describe('AdminThemeSwitcher neutral selection', () => {
  it('keeps one neutral pressed control and preserves exact preference callback and button identity', () => {
    setTheme.mockClear();
    render(<AdminThemeSwitcher />);
    const light = screen.getByRole('button',{name:'Light'});
    const dark = screen.getByRole('button',{name:'Dark'});
    const system = screen.getByRole('button',{name:'System'});
    expect(light).toHaveClass('aru-selected');
    expect(light).toHaveAttribute('aria-pressed','true');
    expect(light).not.toHaveClass('bg-purple-600','text-white');
    expect(dark).not.toHaveClass('aru-selected');
    fireEvent.click(dark);
    expect(setTheme).toHaveBeenCalledTimes(1);
    expect(setTheme).toHaveBeenCalledWith('dark');
    expect(dark).toHaveAttribute('aria-pressed','true');
    expect(dark).toHaveClass('aru-selected');
    expect(light).toHaveAttribute('aria-pressed','false');
    expect(light).not.toHaveClass('aru-selected');
    expect(screen.getByRole('button',{name:'Dark'})).toBe(dark);
    fireEvent.click(system);
    expect(setTheme).toHaveBeenLastCalledWith('system');
    expect(system).toHaveClass('aru-selected');
    expect(dark).not.toHaveClass('aru-selected');
  });
});
