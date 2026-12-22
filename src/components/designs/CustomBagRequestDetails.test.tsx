import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import drawer from './CartDrawer.tsx?raw';
import { CustomBagRequestDetails } from './CustomBagRequestDetails';

it('keeps the total visible and long policies in an independent native disclosure', () => {
  const remove = vi.fn();
  const policy = 'Cancellation details '.repeat(20);
  const { container } = render(
    <div style={{ width: 320 }}>
      <button onClick={remove}>Remove extra-long product name</button>
      <CustomBagRequestDetails total="₦1,234,500.00"><p>{policy}</p></CustomBagRequestDetails>
    </div>,
  );
  const details = container.querySelector('details')!;
  const summary = screen.getByText('View details').closest('summary')!;
  expect(details.open).toBe(false);
  expect(summary.textContent).toContain('₦1,234,500.00');
  expect(summary.textContent).not.toContain('Cancellation details');
  expect(summary.className).toContain('flex-wrap');
  fireEvent.click(summary);
  expect(details.open).toBe(true);
  expect(remove).not.toHaveBeenCalled();
  expect(drawer).toContain('grid-cols-[auto_minmax(0,1fr)_auto]');
  expect(drawer).toContain('aria-label={`Remove ${customLine.sourceTitle} from your bag`}');
});
