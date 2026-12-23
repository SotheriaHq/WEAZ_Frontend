import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkingHoursEditor, { DEFAULT_WORKING_HOURS } from './WorkingHoursEditor';

describe('Working hours switches', () => {
  it('names each day and preserves schedule save semantics', () => {
    const onChange = vi.fn();
    render(<WorkingHoursEditor value={DEFAULT_WORKING_HOURS} timezone="Africa/Lagos" onChange={onChange} />);
    expect(screen.getByRole('switch', { name: 'Sunday open' })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('switch', { name: 'Monday open' }));
    expect(onChange).toHaveBeenCalledWith({
      timezone: 'Africa/Lagos',
      workingHours: { ...DEFAULT_WORKING_HOURS, monday: { ...DEFAULT_WORKING_HOURS.monday, closed: true } },
    });
  });
});
