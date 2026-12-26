import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import OrdersOffStamp from './OrdersOffStamp';

describe('OrdersOffStamp', () => {
  it('draws the red Orders off stamp out of the button flow', () => {
    render(<OrdersOffStamp className="-top-2" />);
    const stamp = screen.getByText('Orders off', { exact: true });
    const wrap = stamp.closest('[data-orders-off-stamp]');
    expect(wrap).toHaveClass('pointer-events-none', 'absolute', '-top-2');
    expect(stamp).toHaveClass('text-rose-900', 'border-rose-700');
  });

  it('shows the same reason on Runway Bag It as on Market cards', () => {
    const runway = readFileSync('src/components/designs/DesignViewModalContent.tsx', 'utf8');
    expect(runway.match(/\{ordersOff \? <OrdersOffStamp className="-top-2" \/> : null\}/g)).toHaveLength(2);
    expect(runway).toContain("data-orders-off={ordersOff ? '' : undefined}");
    const css = readFileSync('src/components/runway/desktopRunwayStage.css', 'utf8');
    expect(css).toContain('.desktop-runway-primary-actions > button[aria-label="Bag It"][data-orders-off]');
    expect(readFileSync('src/components/designs/StoreProductCard.tsx', 'utf8')).toContain('<OrdersOffStamp');
  });
});
