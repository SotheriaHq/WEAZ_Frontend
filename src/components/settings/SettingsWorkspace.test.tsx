import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsWorkspace from './SettingsWorkspace';

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => vi.unstubAllGlobals());

describe('Settings workspace', () => {
  it('keeps the detail mounted while the desktop rail opens and closes on its right', () => {
    render(<SettingsWorkspace onBack={vi.fn()} navigation={() => <nav aria-label="Test sections" />}>
      <input aria-label="In-progress setting" />
    </SettingsWorkspace>);
    const input = screen.getByRole('textbox');
    const rail = screen.getByRole('complementary', { name: 'Settings menu' });
    expect(input.closest('#settings-detail')?.nextElementSibling).toBe(rail);
    fireEvent.change(input, { target: { value: 'Retained draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hide Settings sections' }));
    expect(screen.getByRole('button', { name: 'Show Settings sections' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('textbox')).toBe(input);
    expect(input).toHaveValue('Retained draft');
  });

  it('opens a modal mobile menu, closes after a selection, and retains a separate Back action', () => {
    const back = vi.fn();
    render(<SettingsWorkspace onBack={back} navigation={(close) => close
      ? <button type="button" onClick={close}>Choose a setting</button> : null}>
      <p>Settings detail</p>
    </SettingsWorkspace>);
    const launcher = screen.getByRole('button', { name: 'Open Settings sections' });
    fireEvent.click(launcher);
    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Settings sections' })).toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Choose a setting' }));
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Back from this Settings page' }));
    expect(back).toHaveBeenCalledOnce();
  });
});
