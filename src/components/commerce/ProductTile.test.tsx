import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductTile } from './ProductTile';

const luminance = (color: string) => {
  const channels = color.match(/[\da-f]{2}/g)!.map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe('listing price roles', () => {
  it('distinguishes the current and former price without restyling children', () => {
    render(<ProductTile.Price price="₦8,000" compareAt="₦10,000"><span>Save 20%</span></ProductTile.Price>);
    expect(screen.getByText('₦8,000')).toHaveClass('aru-price-current', 'font-black');
    expect(screen.getByText('₦10,000')).toHaveClass('aru-price-former');
    expect(screen.getByText('Save 20%')).not.toHaveClass('aru-price-current', 'aru-price-former');
  });

  it('provides readable text colors for light, dark and media surfaces', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const [light, dark] = [...css.matchAll(/--wiez-brand-mark-strong:\s*(#[\da-f]{6})/g)].map((match) => match[1]);
    const former = css.match(/--aru-price-former:\s*(#[\da-f]{6})/)![1];
    const overlay = css.match(/--aru-price-on-media:\s*(#[\da-f]{6})/)![1];
    expect(contrast(light, '#f1f5f9')).toBeGreaterThan(4.5);
    expect(contrast(dark, '#27272a')).toBeGreaterThan(4.5);
    expect(contrast(former, '#f1f5f9')).toBeGreaterThan(4.5);
    expect(contrast(overlay, '#474747')).toBeGreaterThan(4.5);
    expect(css).toMatch(/\.aru-price-former\s*\{[^}]*text-decoration-line:\s*line-through/);
  });
});
