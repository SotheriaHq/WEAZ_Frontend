import { describe, expect, it } from 'vitest';
import { describeReconciliationCoverage } from './reconciliationCoverage';

describe('reconciliation scan coverage', () => {
  it('shows legacy progress without claiming an observation mode', () => {
    expect(describeReconciliationCoverage()).toEqual({ label: 'Not tracked', note: null });
    expect(describeReconciliationCoverage({ tracked: false, complete: false, consistency: 'UNTRACKED', pointInTime: false }))
      .toEqual({ label: 'Not tracked', note: null });
    expect(describeReconciliationCoverage({ tracked: true, complete: false, scanned: { PAYOUTS: 2 } })).toEqual({
      label: 'Partial scan · 2 checked so far', note: null,
    });
  });

  it('distinguishes completed traversal from an as-of attestation', () => {
    expect(describeReconciliationCoverage({
      tracked: true, complete: true, scanned: { LEDGER_ACCOUNTS: 2, BRAND_POSITIONS: 1 },
      consistency: 'ROLLING_PAGE_SNAPSHOTS', pointInTime: false,
    })).toEqual({
      label: 'Scan complete · 3 checked',
      note: 'Rolling observations, not a point-in-time snapshot.',
    });
  });
});
