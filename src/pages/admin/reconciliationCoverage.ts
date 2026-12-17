import type { AdminReconciliationCoverage } from '@/types/admin';

export function describeReconciliationCoverage(coverage?: AdminReconciliationCoverage) {
  const note = coverage?.consistency === 'ROLLING_PAGE_SNAPSHOTS' && coverage.pointInTime === false
    ? 'Rolling observations, not a point-in-time snapshot.'
    : null;
  if (!coverage?.tracked) return { label: 'Not tracked', note };
  const scanned = Object.values(coverage.scanned ?? {})
    .reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0)
    .toLocaleString();
  return {
    label: coverage.complete ? `Scan complete · ${scanned} checked` : `Partial scan · ${scanned} checked so far`,
    note,
  };
}
