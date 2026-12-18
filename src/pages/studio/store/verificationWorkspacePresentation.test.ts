import { describe, expect, it } from 'vitest';
import { getBrandBadgeDisplay, getVisitAppointmentState } from './verificationWorkspacePresentation';

describe('verification workspace presentation', () => {
  it('does not equate approved with public badge visibility', () => {
    expect(getBrandBadgeDisplay('APPROVED', false)).toMatchObject({ approved: true, visible: false, label: 'Verified Badge Hidden' });
    expect(getBrandBadgeDisplay('APPROVED', true)).toMatchObject({ approved: true, visible: true });
    expect(getBrandBadgeDisplay('PHYSICAL_PENDING', true)).toMatchObject({ approved: false, visible: false });
  });
  it('distinguishes loading, an unavailable check and a checked empty appointment', () => {
    expect(getVisitAppointmentState(null, true, false)).toBe('loading');
    expect(getVisitAppointmentState(null, true, true)).toBe('error');
    expect(getVisitAppointmentState(null, false, false)).toBe('empty');
    expect(getVisitAppointmentState({}, false, false)).toBe('ready');
  });
});
