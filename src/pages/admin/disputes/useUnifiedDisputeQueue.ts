import { useCallback, useEffect, useMemo, useState } from 'react';

import { adminDisputesApi } from '@/api/AdminApi';
import { customOrdersAdminApi, type DisputeQueueRow } from '@/api/CustomOrderApi';
import type { AdminDispute } from '@/types/admin';
import { adminVerificationRequirement } from '@/auth/adminVerificationRequirement';
import { unwrapApiResponse } from '@/types/auth';

import { disputeDeadline } from './disputeDeadline';

export type DisputeKind = 'ORDER' | 'GENERAL';

export interface UnifiedDisputeRow {
  key: string;
  kind: DisputeKind;
  id: string;
  title: string;
  subtitle: string | null;
  status: string;
  reason: string;
  openedAt: string;
  ownerId: string | null;
  ownerLabel: string;
  overdue: boolean;
  overdueLabel?: string | null;
  order?: DisputeQueueRow;
  generic?: AdminDispute;
}

function describeReason(reason: string): string {
  return reason
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

function mapOrderDispute(row: DisputeQueueRow): UnifiedDisputeRow {
  const deadline = disputeDeadline(row);
  return {
    key: `order:${row.id}`,
    kind: 'ORDER',
    id: row.id,
    title: row.order?.title ?? 'Custom order',
    subtitle: row.order
      ? [row.order.buyerName ?? row.order.buyerEmail, row.order.brandName]
          .filter(Boolean)
          .join(' · ')
      : null,
    status: row.status,
    reason: describeReason(row.reasonType),
    openedAt: row.openedAt,
    ownerId: row.claimedByAdminId,
    ownerLabel: row.claimedByAdminId
      ? row.claimedByAdminName
        ? `Claimed by ${row.claimedByAdminName}`
        : 'Claimed'
      : 'Unclaimed',
    overdue: deadline.overdue,
    overdueLabel: deadline.overdueLabel,
    order: row,
  };
}

function mapGenericDispute(row: AdminDispute): UnifiedDisputeRow {
  const reporter = row.reporter
    ? `${row.reporter.firstName} ${row.reporter.lastName}`.trim() || row.reporter.email
    : null;
  return {
    key: `general:${row.id}`,
    kind: 'GENERAL',
    id: row.id,
    title: row.description.slice(0, 80) || 'Dispute',
    subtitle: reporter ? `Reported by ${reporter}` : null,
    status: row.status,
    reason: describeReason(row.type),
    openedAt: row.createdAt,
    ownerId: row.assignedToId,
    ownerLabel: row.assignedToId ? 'Assigned' : 'Unassigned',
    overdue: false,
    generic: row,
  };
}

export interface DisputeQueueFilters {
  ownership: '' | 'unclaimed' | 'mine' | 'others' | 'overdue';
  kind: '' | DisputeKind;
  search: string;
}

export function useUnifiedDisputeQueue(filters: DisputeQueueFilters) {
  const [rows, setRows] = useState<UnifiedDisputeRow[]>([]);
  const [counts, setCounts] = useState({ unclaimed: 0, mine: 0, overdue: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verificationRequired, setVerificationRequired] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setVerificationRequired(false);
    try {
      const wantsOrders = filters.kind !== 'GENERAL';
      const wantsGeneric =
        filters.kind !== 'ORDER' &&
        !filters.ownership;

      const [orderResult, genericResult] = await Promise.allSettled([
        wantsOrders
          ? customOrdersAdminApi.getDisputeQueue({
              limit: 50,
              ...(filters.ownership ? { ownership: filters.ownership } : {}),
              ...(filters.search ? { search: filters.search } : {}),
            })
          : Promise.resolve(null),
        wantsGeneric ? adminDisputesApi.list({ limit: '50' }) : Promise.resolve(null),
      ]);

      const next: UnifiedDisputeRow[] = [];

      if (orderResult.status === 'fulfilled' && orderResult.value) {
        next.push(...orderResult.value.items.map(mapOrderDispute));
        setCounts(orderResult.value.counts);
      }

      if (genericResult.status === 'fulfilled' && genericResult.value) {
        const data = unwrapApiResponse<
          { items?: AdminDispute[] } | AdminDispute[]
        >(genericResult.value.data as never);
        const items = Array.isArray(data) ? data : (data.items ?? []);
        next.push(...items.map(mapGenericDispute));
      }

      const failures = [orderResult, genericResult].filter((result): result is PromiseRejectedResult => result.status === 'rejected');
      if (failures.length) {
        const reason = failures.map(failure => adminVerificationRequirement(failure.reason)).find(Boolean);
        if (reason) {
          setVerificationRequired(true);
          setError(reason);
          setRows([]);
          setCounts({ unclaimed: 0, mine: 0, overdue: 0 });
          return;
        }
        setError('Disputes could not be fully loaded. Retry to view the complete list.');
      }

      next.sort((left, right) => {
        if (left.overdue !== right.overdue) return left.overdue ? -1 : 1;
        return Date.parse(left.openedAt) - Date.parse(right.openedAt);
      });

      setRows(next);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Disputes could not be loaded.',
      );
    } finally {
      setLoading(false);
    }
  }, [filters.kind, filters.ownership, filters.search]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!filters.search.trim()) return rows;
    const term = filters.search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        row.title.toLowerCase().includes(term) ||
        (row.subtitle ?? '').toLowerCase().includes(term),
    );
  }, [rows, filters.search]);

  return { rows: filtered, counts, loading, error, verificationRequired, reload: load };
}
