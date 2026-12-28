import { describe, expect, it } from 'vitest';
import { disputeDeadline } from './disputeDeadline';

const claimDueAt = '2026-12-14T10:00:00Z';
const decisionDueAt = '2026-12-28T10:00:00Z';
const base = { status: 'ADMIN_REVIEW', claimedByAdminId: null, claimDueAt, claimOverdue: true };
describe('admin dispute deadline presentation', () => {
  it('shows unclaimed claim deadlines separately', () => {
    expect(disputeDeadline(base)).toEqual({ label: 'Claim due', dueAt: claimDueAt, overdue: true, overdueLabel: 'Unclaimed — overdue' });
  });
  it('uses the server decision deadline for the assigned case, not stale claim flags', () => {
    expect(disputeDeadline({ ...base, claimedByAdminId: 'fixture-admin', decisionDueAt, decisionOverdue: false })).toEqual({ label: 'Decision due', dueAt: decisionDueAt, overdue: false, overdueLabel: null });
  });
  it('labels claimed overdue cases as decision overdue', () => {
    expect(disputeDeadline({ ...base, claimedByAdminId: 'fixture-admin', decisionDueAt, decisionOverdue: true })).toMatchObject({ overdue: true, overdueLabel: 'Decision — overdue' });
  });
  it.each(['RESOLVED', 'CLOSED'])('does not paint a historical %s deadline overdue', status => {
    expect(disputeDeadline({ ...base, status, claimedByAdminId: 'fixture-admin', decisionDueAt, decisionOverdue: true })).toMatchObject({ dueAt: decisionDueAt, overdue: false, overdueLabel: null });
  });
  it('does not invent a decision due date during mixed-version deployment', () => {
    expect(disputeDeadline({ ...base, claimedByAdminId: 'fixture-admin' })).toEqual({ label: 'Decision due', dueAt: null, overdue: false, overdueLabel: null });
  });
});
