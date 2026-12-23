import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkingHoursEditor, { DEFAULT_WORKING_HOURS, isWorkingHoursValid } from './WorkingHoursEditor';

function Harness({ disabled = false }: { disabled?: boolean }) {
  const [draft, setDraft] = useState({ workingHours: DEFAULT_WORKING_HOURS, timezone: 'Africa/Lagos' });
  return <><WorkingHoursEditor value={draft.workingHours} timezone={draft.timezone} onChange={setDraft} disabled={disabled} />
    <button type="button" disabled={!isWorkingHoursValid(draft.workingHours)}>Save working hours</button>
    <output data-testid="draft">{JSON.stringify(draft)}</output></>;
}

describe('compact working hours editor', () => {
  it('shows every full weekday, one timezone and one closed day, with direct edit and preserved times', () => {
    render(<Harness />);
    for (const day of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']) {
      expect(screen.getByRole('switch', { name: day + ' open' })).toBeInTheDocument();
    }
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.getByText('Timezone', { exact: true })).toBeInTheDocument();
    expect(screen.queryByLabelText('Monday opening time')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit Monday hours/ }));
    expect(screen.getByLabelText('Monday opening time')).toHaveValue('09:00');
    fireEvent.change(screen.getByLabelText('Monday opening time'), { target: { value: '10:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: /Edit Monday hours, 10:30 to 18:00/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Monday open' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Monday open' }));
    expect(screen.getByRole('button', { name: /Edit Monday hours, 10:30 to 18:00/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Tuesday hours, 09:00 to 18:00/ })).toBeInTheDocument();
    expect(screen.getByTestId('draft')).toHaveTextContent('Africa/Lagos');
  });

  it('surfaces invalid range even when collapsed and blocks every closed day', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /Edit Tuesday hours/ }));
    fireEvent.change(screen.getByLabelText('Tuesday closing time'), { target: { value: '08:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Tuesday: close must be after open.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save working hours' })).toBeDisabled();
    for (const day of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']) fireEvent.click(screen.getByRole('switch',{name:day+' open'}));
    expect(screen.getByText('Keep at least one day open.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save working hours' })).toBeDisabled();
    fireEvent.click(screen.getByRole('switch', { name: 'Sunday open' }));
    expect(screen.getByRole('button', { name: 'Save working hours' })).toBeEnabled();
  });

  it('retains fulfilment warning via accessible disclosure and disables draft controls while saving', () => {
    const change = vi.fn();
    render(<WorkingHoursEditor value={DEFAULT_WORKING_HOURS} timezone="Africa/Lagos" onChange={change} disabled />);
    expect(screen.getByRole('switch', { name: 'Monday open' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Edit Monday hours/ })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('About working hours'));
    expect(screen.getByText(/Fulfilment timers only count during your open hours/)).toBeVisible();
    expect(change).not.toHaveBeenCalled();
  });
});
