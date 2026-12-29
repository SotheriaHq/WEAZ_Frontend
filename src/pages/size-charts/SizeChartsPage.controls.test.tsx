import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import SizeChartsPage from './SizeChartsPage';

const api = vi.hoisted(() => ({
  getDisplayChartPreference: vi.fn().mockResolvedValue({ displayChartFamily: 'UK', updatedAtMs: 1 }),
  updateDisplayChartPreference: vi.fn(),
}));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: api }));
vi.mock('@/components/sizing/MeasurementGuideWorkspace', () => ({ default: () => null }));

it('keeps active measurement units neutral and indicates the current preference without a tinted card', async () => {
  render(<MemoryRouter><SizeChartsPage /></MemoryRouter>);
  await waitFor(() => expect(api.getDisplayChartPreference).toHaveBeenCalled());
  const group = screen.getByRole('group', { name: 'Measurement units' });
  const cm = within(group).getByRole('button', { name: 'Centimeters (cm)' });
  const inches = within(group).getByRole('button', { name: 'Inches (in)' });
  for (const button of [cm, inches]) expect(button).toHaveClass('bg-transparent', 'border-0');
  expect(cm).toHaveAttribute('aria-pressed', 'true');
  expect(cm.firstElementChild).toHaveClass('scale-[1.08]');
  expect(inches.firstElementChild).not.toHaveClass('scale-[1.08]');
  expect(screen.getAllByText('Unit: CM')).toHaveLength(2);
  fireEvent.click(inches);
  expect(cm).toHaveAttribute('aria-pressed', 'false');
  expect(inches).toHaveAttribute('aria-pressed', 'true');
  expect(inches.firstElementChild).toHaveClass('scale-[1.08]');
  expect(cm.firstElementChild).not.toHaveClass('scale-[1.08]');
  expect(screen.getAllByText('Unit: IN')).toHaveLength(2);
  const marker = screen.getByText('Current preference:');
  const card = marker.closest('[aria-current="true"]');
  expect(card).toBeTruthy();
  expect(card?.className).not.toMatch(/purple|violet|fuchsia/);
  expect(api.updateDisplayChartPreference).not.toHaveBeenCalled();
});
