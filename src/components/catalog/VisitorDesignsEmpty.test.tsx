import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VisitorDesignsEmpty from './VisitorDesignsEmpty';

describe('VisitorDesignsEmpty', () => {
  it('keeps the plain empty message when no search is active', () => {
    render(<VisitorDesignsEmpty query="  " onClear={vi.fn()} />);
    expect(screen.getByText('No designs available.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('says the search matched nothing and offers to clear it', () => {
    const onClear = vi.fn();
    render(<VisitorDesignsEmpty query="zzqx" onClear={onClear} />);
    expect(screen.getByRole('status')).toHaveTextContent('No designs match “zzqx”.');
    expect(screen.queryByText('No designs available.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
