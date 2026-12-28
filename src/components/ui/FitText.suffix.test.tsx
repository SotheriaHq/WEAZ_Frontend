import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import FitText from './FitText';
import header from '@/components/catalog/ProfileHeader.tsx?raw';

beforeAll(() => {
  if (!('ResizeObserver' in window)) {
    (window as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  }
});

describe('FitText suffix', () => {
  it('renders the suffix inside the same allocation, right after the text', () => {
    render(<FitText text="The 02 Liners" maxPx={24} fillAvailable suffix={<span>seal</span>} />);
    const text = screen.getByText('The 02 Liners');
    const seal = screen.getByText('seal');
    expect(text.parentElement).toBe(seal.parentElement?.parentElement);
    expect(text.nextElementSibling).toBe(seal.parentElement);
  });

  it('keeps the brand header badges beside the name', () => {
    expect(header).toMatch(/<FitText\s+text=\{profileName\}[\s\S]*?suffix=\{<span[\s\S]*?VerifiedBrandBadge[\s\S]*?<\/span>\}\s*\/>/);
  });
});
