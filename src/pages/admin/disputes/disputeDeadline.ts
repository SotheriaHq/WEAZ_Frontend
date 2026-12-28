import type { DisputeQueueRow } from '@/api/CustomOrderApi';

type DeadlineFields = Pick<DisputeQueueRow, 'status' | 'claimedByAdminId' | 'claimDueAt' | 'claimOverdue' | 'decisionDueAt' | 'decisionOverdue'>;

/** Display only the authoritative deadline for the current ownership state. */
export function disputeDeadline(row: DeadlineFields) {
  const claimed = Boolean(row.claimedByAdminId);
  const closed = row.status === 'RESOLVED' || row.status === 'CLOSED';
  const dueAt = claimed ? row.decisionDueAt ?? null : row.claimDueAt;
  const overdue = !closed && Boolean(dueAt) && (claimed ? row.decisionOverdue === true : row.claimOverdue === true);
  return {
    label: claimed ? 'Decision due' : 'Claim due',
    dueAt,
    overdue,
    overdueLabel: overdue ? (claimed ? 'Decision — overdue' : 'Unclaimed — overdue') : null,
  };
}
