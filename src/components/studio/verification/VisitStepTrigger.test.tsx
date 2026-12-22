import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import type { BrandVisitView } from '@/api/PhysicalVerificationApi';
import { VisitStepTrigger, VisitScheduleModal } from './VisitScheduleModal';

const visit = (overrides: Partial<BrandVisitView>): BrandVisitView =>
  ({
    id: 'pv_1',
    status: 'SCHEDULE_PROPOSED',
    mode: 'VIDEO_CALL',
    canRespond: false,
    selectedSlotAt: null,
    ...overrides,
  }) as BrandVisitView;

describe('VisitStepTrigger', () => {
  it('pulses and asks for a time only while the brand owes an answer', () => {
    const onOpen = vi.fn();
    render(<VisitStepTrigger visit={visit({ canRespond: true })} onOpen={onOpen} />);
    const button = screen.getByRole('button', {
      name: 'Action needed: choose a time for your video call',
    });
    expect(button.className).toContain('animate-attention-beat');
    expect(button.textContent).toContain('Choose time');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each(['PENDING_ASSIGNMENT', 'ASSIGNED'] as const)('keeps %s read-only before any team offer', (status) => {
    const pending = visit({ status, mode: 'IN_PERSON', adminInitiated: false, offerVersion: null,
      canRespond: false, canDecline: true, canRequestVideoCall: true, proposedWindows: [], brandProposedWindows: [] });
    render(<VisitScheduleModal visit={pending} open onClose={() => undefined} onChanged={async () => undefined} />);
    expect(screen.getByText('Waiting for the verification team')).toBeInTheDocument();
    expect(screen.getByText(/No action is needed from you yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /prefer a video call|decline verification|choose time/i })).not.toBeInTheDocument();
  });

  it('is quiet once the time is booked', () => {
    render(
      <VisitStepTrigger
        visit={visit({
          status: 'SCHEDULE_CONFIRMED',
          mode: 'IN_PERSON',
          selectedSlotAt: '2026-12-20T10:00:00.000Z',
        })}
        onOpen={() => undefined}
      />,
    );
    const button = screen.getByRole('button', {
      name: 'Open your verification visit details',
    });
    expect(button.className).not.toContain('animate-attention-beat');
    expect(button.textContent).toBe('Appointment');
  });
});
