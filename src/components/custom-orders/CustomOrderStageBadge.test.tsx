import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CustomOrderStageBadge, isPostProductionStatus } from './CustomOrderUi';

describe('CustomOrderStageBadge', () => {
  it.each([
    'COMPLETED',
    'CLOSED',
    'IN_TRANSIT',
    'DELIVERED_PENDING_BUYER_CONFIRMATION',
    'REJECTED_BY_BRAND',
  ])('leaves the production stage out once the order is %s', (status) => {
    const { container } = render(
      <CustomOrderStageBadge status={status} stage='READY_FOR_DELIVERY' />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(isPostProductionStatus(status)).toBe(true);
  });

  it.each(['IN_PRODUCTION', 'READY_FOR_DISPATCH', 'DISPUTED'])(
    'shows the stage while the order is %s',
    (status) => {
      render(<CustomOrderStageBadge status={status} stage='DESIGN_MODE' />);
      expect(screen.getByText('✂️ Design Mode')).toBeInTheDocument();
    },
  );

  it('falls back to Order Placed when no stage is set', () => {
    render(<CustomOrderStageBadge status='ACCEPTED' stage={null} />);
    expect(screen.getByText('🧾 Order Placed')).toBeInTheDocument();
  });
});
