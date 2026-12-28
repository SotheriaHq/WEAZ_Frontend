import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type React from 'react';
import SizeFitSettings from './SizeFitSettings';

const mocks = vi.hoisted(() => ({
  get: vi.fn(), update: vi.fn(), error: vi.fn(), success: vi.fn(), navigate: vi.fn(),
}));

vi.mock('@/api/SizeFitApi', () => ({
  SizeFitApi: { getMyProfile: mocks.get, updateSettings: mocks.update },
}));
vi.mock('@/components/ui/Select', () => ({
  Select: (props: React.ComponentProps<'select'>) => <select {...props} />,
}));
vi.mock('@/api/httpClient', () => ({ apiClient: {} }));
vi.mock('react-redux', () => ({ useDispatch: () => vi.fn(), useSelector: () => null }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: mocks.success } }));

const initial = {
  visibility: 'PRIVATE',
  sharePolicy: 'REQUIRE_PERMISSION',
  notifyOnShare: true,
  requireUpdateEveryDays: 14,
};

describe('size fitting reminder settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue(initial);
  });
  afterEach(cleanup);

  it('opens the measurements window on the profile', async () => {
    render(<SizeFitSettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit my measurements' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/profile?tab=fits');
  });

  it('never submits zero and submits a valid correction without changing privacy', async () => {
    mocks.update.mockResolvedValue({ ...initial, requireUpdateEveryDays: 90 });
    render(<SizeFitSettings />);
    const input = await screen.findByRole('textbox', { name: /Reminder Every/ });
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: '0' } });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '90' } });
    fireEvent.click(save);
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.update).toHaveBeenCalledWith({ ...initial, requireUpdateEveryDays: 90 });
  });

  it('does not show success unless the returned cadence matches', async () => {
    mocks.update.mockResolvedValue(initial);
    render(<SizeFitSettings />);
    const input = await screen.findByRole('textbox', { name: /Reminder Every/ });
    fireEvent.change(input, { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
