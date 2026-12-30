import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfileHeaderQuickEditModal from './ProfileHeaderQuickEditModal';

const baseValues = {
  brandFullName: 'Synthetic Brand',
  brandCountry: 'Nigeria',
  brandState: 'Lagos State',
  brandCity: 'Eti-Osa',
  brandTags: ['Couture'],
};

const submit = () => fireEvent.submit(screen.getByPlaceholderText('City').closest('form')!);
const change = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });

describe('ProfileHeaderQuickEditModal location check', () => {
  it('keeps Brand Vibe tags neutral with a stable check slot and no implicit save', () => {
    const onSubmit = vi.fn();
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    const couture = screen.getByRole('button', {name: /Couture/});
    const luxury = screen.getByRole('button', {name: /Luxury/});
    const mark = luxury.querySelector('span[aria-hidden="true"]');
    expect(couture).toHaveAttribute('aria-pressed','true');
    expect(couture).toHaveClass('aru-selected');
    expect(couture).not.toHaveClass('bg-purple-600','shadow-neon');
    expect(luxury).toHaveAttribute('aria-pressed','false');
    expect(luxury).not.toHaveClass('aru-selected');
    expect(mark).toHaveClass('size-3','shrink-0','invisible');
    fireEvent.click(luxury);
    expect(luxury).toHaveAttribute('aria-pressed','true');
    expect(luxury).toHaveClass('aru-selected');
    expect(luxury.querySelector('span[aria-hidden="true"]')).toBe(mark);
    expect(mark).not.toHaveClass('invisible');
    fireEvent.click(luxury);
    expect(luxury).toHaveAttribute('aria-pressed','false');
    expect(mark).toHaveClass('invisible');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses an intentionally edited area that is not in the chosen state', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={{ ...baseValues, brandState: 'Bayelsa State', brandCity: 'Yenagoa' }} onSubmit={onSubmit} onClose={() => {}} />);
    change('City', 'Ikeja');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent("Ikeja isn't an area of Bayelsa State");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves only the intentionally changed area once it matches the state', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('City', 'Ikeja');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ brandFullName: 'Synthetic Brand', brandCity: 'Ikeja', brandTags: ['Couture'] });
  });

  it('leaves a historical inconsistent location untouched during an unrelated tag change', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={{ ...baseValues, brandCountry: 'American Samoa' }} onSubmit={onSubmit} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Luxury/ }));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ brandFullName: 'Synthetic Brand', brandTags: ['Couture', 'Luxury'] });
    expect(screen.getByPlaceholderText('State')).toHaveValue('Lagos State');
    expect(screen.getByPlaceholderText('City')).toHaveValue('Eti-Osa');
  });

  it('clears both stale descendants on a deliberate country change and submits explicit nulls', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('Country', 'American Samoa');
    expect(screen.getByPlaceholderText('State')).toHaveValue('');
    expect(screen.getByPlaceholderText('City')).toHaveValue('');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ brandCountry: 'American Samoa', brandState: null, brandCity: null });
  });

  it('clears the city on a deliberate state change without resubmitting country', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('State', 'Ogun State');
    expect(screen.getByPlaceholderText('City')).toHaveValue('');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ brandState: 'Ogun State', brandCity: null });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('brandCountry');
  });

  it('does not let a deliberately re-entered Nigerian state and area pair pass under a different country', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('Country', 'American Samoa');
    change('State', 'Lagos State');
    change('City', 'Eti-Osa');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('This state and area are in Nigeria');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects a known Unicode-hyphen area from a different Nigerian state', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={{ ...baseValues, brandState: 'Ogun State', brandCity: 'Abeokuta South' }} onSubmit={onSubmit} onClose={() => {}} />);
    change('City', 'Eti–Osa');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent("Eti–Osa isn't an area of Ogun State");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('allows deliberate free text in a known Nigerian state when the relationship is unknown', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('City', 'Unlisted Place');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ brandCity: 'Unlisted Place' });
  });

  it('continues to accept free text where the locale relationship is not known', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProfileHeaderQuickEditModal open initialValues={baseValues} onSubmit={onSubmit} onClose={() => {}} />);
    change('Country', 'Atlantis');
    change('State', 'North');
    change('City', 'Unlisted Place');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ brandCountry: 'Atlantis', brandState: 'North', brandCity: 'Unlisted Place' });
  });
});
