import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StoreWizardData } from '@/types/storeWizard';
import StoreSocialStep from './StoreSocialStep';
import { normalizeStoreWebsite } from '@/utils/storeSetup';

function Fixture({ onContinue, onSkip, onChange }: { onContinue: () => void; onSkip: () => void; onChange: (updates: Partial<StoreWizardData>) => void }) {
  const [data, setData] = useState({ website: '', instagram: '', tiktok: '', twitter: '' } as StoreWizardData);
  return <StoreSocialStep data={data} onChange={(updates) => { onChange(updates); setData(previous => ({ ...previous, ...updates })); }}
    onBack={vi.fn()} onContinue={onContinue} onSkip={onSkip} />;
}

describe('optional store website validation', () => {
  it('rejects invalid and unsafe values without losing the entered value or claiming Added', () => {
    const onContinue = vi.fn(), onSkip = vi.fn(), onChange = vi.fn();
    render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Website' });
    fireEvent.change(input, { target: { value: 'not-a-url' } });
    expect(input).toHaveValue('not-a-url');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid HTTPS website');
    expect(screen.queryByText('Website Added')).not.toBeInTheDocument();
    expect(screen.getByText('Website not added')).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    fireEvent.click(next);
    expect(onContinue).not.toHaveBeenCalled();
    expect(input).toHaveValue('not-a-url');
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith({ website: '' });
  });

  it('permits empty or safe websites and canonicalizes bare domains consistently with outbound policy', () => {
    expect(normalizeStoreWebsite('')).toBe('');
    expect(normalizeStoreWebsite('https://another.example')).toBe('https://another.example');
    expect(normalizeStoreWebsite('another.example')).toBe('https://another.example');
    expect(normalizeStoreWebsite('http://another.example')).toBeNull();
    expect(normalizeStoreWebsite('https://localhost')).toBeNull();
    expect(normalizeStoreWebsite('javascript:alert(1)')).toBeNull();
    const onContinue = vi.fn(), onSkip = vi.fn(), onChange = vi.fn();
    render(<Fixture onContinue={onContinue} onSkip={onSkip} onChange={onChange} />);
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeEnabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Website' }), { target: { value: 'another.example' } });
    expect(screen.getByText('Website Added')).toBeInTheDocument();
    expect(next).toBeEnabled();
    fireEvent.click(next);
    expect(onChange).toHaveBeenLastCalledWith({ website: 'https://another.example' });
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
