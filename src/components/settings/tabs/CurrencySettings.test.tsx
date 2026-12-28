import type React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/currency/displayCurrency', () => ({
  AUTO_CURRENCY: 'AUTO',
  BASE_CURRENCY: 'NGN',
  setDisplayCurrencyPreference: vi.fn(),
  useDisplayCurrency: () => ({
    preference: 'AUTO',
    loadedAt: 0,
    data: {
      displayCurrency: 'NGN',
      rates: { SLE: { rate: 1, asOf: '' }, XCG: { rate: 1, asOf: '' }, ZWG: { rate: 1, asOf: '' }, NGN: { rate: 1, asOf: '' } },
    },
  }),
}));

vi.mock('@/components/ui/Select', () => ({
  Select: ({ children, value }: { children: React.ReactNode; value: string }) => (
    <select value={value} onChange={() => undefined}>
      {children}
    </select>
  ),
}));

describe('CurrencySettings', () => {
  const original = Intl.DisplayNames;

  afterEach(() => {
    Intl.DisplayNames = original;
    vi.resetModules();
  });

  it('names newer currencies when the browser only answers with their code', async () => {
    Intl.DisplayNames = class {
      of(code: string) {
        return code === 'NGN' ? 'Nigerian Naira' : code;
      }
    } as unknown as typeof Intl.DisplayNames;
    vi.resetModules();
    const { default: CurrencySettings } = await import('./CurrencySettings');
    render(<CurrencySettings />);

    const text = document.body.textContent ?? '';
    expect(screen.getByText('Currency')).toBeTruthy();
    expect(text).toContain('Sierra Leonean Leone (SLE)');
    expect(text).toContain('Caribbean Guilder (XCG)');
    expect(text).toContain('Zimbabwe Gold (ZWG)');
    expect(text).toContain('Nigerian Naira (NGN)');
  });
});
