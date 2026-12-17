import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/context/ThemeContext';

const setSystemDark = (matches: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
};

describe('third-party theme alignment', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    document.documentElement.style.colorScheme = '';
    setSystemDark(false);
  });

  it('keeps unused component-library styles out of the public entry point', () => {
    const mainTsx = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8');

    expect(mainTsx).toContain("import './index.css'");
    expect(mainTsx).not.toContain("import 'primereact/");
    expect(mainTsx).not.toContain("import 'primeicons/");
  });

  it('binds PrimeReact and portal surface selectors to ARU semantic tokens', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

    expect(css).toMatch(/(?:^|\n)\.p-dropdown-panel,[^{]*\.p-dialog,[^{]*\{\s*background-color:\s*var\(--p-overlay-bg\)/);
    expect(css).toContain('--surface-a: var(--surface-primary)');
    expect(css).toContain('--text-color: var(--text-primary)');
    expect(css).toContain('.p-dropdown-panel');
    expect(css).toContain('.p-dialog');
    expect(css).toContain('.p-calendar');
    expect(css).toContain('.p-component-overlay');
    expect(css).toContain('[data-sonner-toast]');
  });

  it('renders PrimeReact-compatible surfaces under ThemeProvider without breaking dark root state', () => {
    render(
      <ThemeProvider defaultTheme="dark">
        <div className="p-dropdown p-component" data-testid="prime-dropdown">
          <span className="p-dropdown-label">Atelier</span>
        </div>
        <div className="p-dropdown-panel p-component" data-testid="prime-portal-panel">
          <div className="p-dropdown-items">
            <div className="p-dropdown-item">Editorial</div>
          </div>
        </div>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('prime-dropdown')).toBeInTheDocument();
    expect(screen.getByTestId('prime-portal-panel')).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themePreference).toBe('dark');
  });
});
