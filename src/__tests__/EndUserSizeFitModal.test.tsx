import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React, { useState } from 'react';
import userEvent from '@testing-library/user-event';
import ProfileActionsBar from '@/components/profile/ProfileActionsBar';
import { describe, expect, it, vi } from 'vitest';
import { EndUserSizeFitModal } from '../pages/profile/EndUserSizeFitModal';
import type { SizeFitProfile } from '../types/sizeFit';

const mockProfile: SizeFitProfile = {
  id: 'sf-1',
  userId: 'u-1',
  visibility: 'PRIVATE',
  sharePolicy: 'REQUIRE_PERMISSION',
  notifyOnShare: true,
  requireUpdateEveryDays: 14,
  version: 1,
  preferredLengthUnit: 'CM',
  preferredWeightUnit: 'KG',
  fitPreference: 'REGULAR',
  label: 'Default',
  measurements: { inseam: 80, sleeve: 60 },
  baselineMeasurementPoints: [
    { key: 'inseam', label: 'Inseam', category: 'BOTTOM', required: true, minValueCm: 40, maxValueCm: 110 },
    { key: 'sleeve', label: 'Sleeve Length', category: 'TOP', required: true, minValueCm: 30, maxValueCm: 80 },
  ],
  notes: 'Tailored fit preference',
  lastUpdatedAt: null,
  nextReminderAt: null,
  isUpdateDue: false,
};

function ProfileFittingsHarness({ onSave, loading = false, saving = false, updateDue = true }: { onSave: () => Promise<void>; loading?: boolean; saving?: boolean; updateDue?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <ProfileActionsBar actions={[
      { key: 'fits', icon: '📏', label: updateDue ? 'Update Fittings' : 'My Fits', onClick: () => setOpen(true) },
      { key: 'share', icon: '↗', label: 'Quick Share', onClick: () => {} },
    ]} />
    <EndUserSizeFitModal open={open} loading={loading} saving={saving} profile={mockProfile} onClose={() => setOpen(false)} onSave={onSave} />
  </>;
}

describe('EndUserSizeFitModal', () => {
  it.each(['Update Fittings', 'My Fits'])('moves focus into %s and restores the profile action on Escape without saving', async (label) => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProfileFittingsHarness onSave={onSave} updateDue={label === 'Update Fittings'} />);
    const opener = screen.getByRole('button', { name: label });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Custom Size/Fits' });
    const headerClose = within(dialog).getAllByRole('button', { name: 'Close', exact: true })[0];
    await waitFor(() => expect(headerClose).toHaveFocus());
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('button', {name:'Save changes'})).toHaveFocus();
    await user.tab();
    expect(headerClose).toHaveFocus();
    const measurement = within(dialog).getByRole('textbox', { name: /Inseam/ });
    await user.click(measurement);
    expect(measurement).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('closes the active length-unit menu first, then closes the fittings dialog on a second Escape', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProfileFittingsHarness onSave={onSave} />);
    const opener = screen.getByRole('button', { name: 'Update Fittings' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Custom Size/Fits' });
    const trigger = within(dialog).getByRole('button', {name:'Length Unit'});
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(dialog).toBeVisible();
    expect(trigger).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('restores the opener from loading modal and skips the disabled save button when trapping focus', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProfileFittingsHarness onSave={onSave} loading />);
    const opener = screen.getByRole('button', { name: 'Update Fittings' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', {name:'Custom Size/Fits'});
    const [header, footer] = within(dialog).getAllByRole('button', {name:'Close',exact:true});
    expect(within(dialog).getByRole('button', {name:'Save changes'})).toBeDisabled();
    await waitFor(()=>expect(header).toHaveFocus());
    await user.tab({shift:true});
    expect(footer).toHaveFocus();
    await user.click(footer);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });
  it('does not render when open is false', () => {
    const { container } = render(
      <EndUserSizeFitModal
        open={false}
        loading={false}
        saving={false}
        profile={mockProfile}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders modal with pinned header without truncation and pinned footer with buttons', () => {
    render(
      <EndUserSizeFitModal
        open={true}
        loading={false}
        saving={false}
        profile={mockProfile}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const heading = screen.getByRole('heading', { name: /custom size\/fits/i });
    expect(heading).toBeInTheDocument();
    expect(heading.className).not.toContain('truncate');

    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    expect(closeButtons.length).toBeGreaterThanOrEqual(2);

    const saveBtn = screen.getByRole('button', { name: /save changes/i });
    expect(saveBtn).toBeInTheDocument();

    const footer = saveBtn.closest('footer');
    expect(footer).toBeInTheDocument();
  });

  it('calls onClose when Close button or top-right X is clicked', () => {
    const onClose = vi.fn();
    render(
      <EndUserSizeFitModal
        open={true}
        loading={false}
        saving={false}
        profile={mockProfile}
        onClose={onClose}
        onSave={vi.fn()}
      />,
    );

    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    fireEvent.click(closeButtons[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('submits updated measurements on Save changes', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <EndUserSizeFitModal
        open={true}
        loading={false}
        saving={false}
        profile={mockProfile}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const inseamInput = document.querySelector('input[name="inseam"]') as HTMLInputElement;
    expect(inseamInput).toBeInTheDocument();
    fireEvent.change(inseamInput, { target: { value: '85' } });

    const saveBtn = screen.getByRole('button', { name: /save changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          measurements: expect.objectContaining({ inseam: 85 }),
          preferredLengthUnit: 'CM',
          visibility: 'PRIVATE',
        }),
      );
    });
  });
});
