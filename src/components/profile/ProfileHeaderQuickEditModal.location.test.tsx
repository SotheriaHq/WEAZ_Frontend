import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfileHeaderQuickEditModal from './ProfileHeaderQuickEditModal';

const baseValues = {
  brandFullName: 'Synthetic Brand',
  brandCountry: 'Nigeria',
  brandState: 'Bayelsa State',
  brandCity: 'Ikeja',
  brandTags: ['couture'],
};

describe('ProfileHeaderQuickEditModal location check', () => {
  it('refuses to save an area that is not in the chosen state', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    fireEvent.submit(screen.getByPlaceholderText('City').closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent("Ikeja isn't an area of Bayelsa State");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves once the area matches the state', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={{ ...baseValues, brandState: 'Lagos State' }} onSubmit={onSubmit} onClose={() => {}} />);
    fireEvent.submit(screen.getByPlaceholderText('City').closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ brandState: 'Lagos State', brandCity: 'Ikeja' });
  });
});
