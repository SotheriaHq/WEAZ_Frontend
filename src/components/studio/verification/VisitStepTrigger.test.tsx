import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import type { BrandVisitView } from '@/api/PhysicalVerificationApi';
import { VisitStepTrigger } from './VisitScheduleModal';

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
