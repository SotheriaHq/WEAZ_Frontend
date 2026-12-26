import React from 'react';
import type { AdminFinanceTransaction } from '@/types/admin';

type Movement = Pick<AdminFinanceTransaction, 'type' | 'referenceType' | 'description' | 'currency' | 'totalAmount'>;

function movementLabel(item: Movement) {
  const type = String(item.type || 'UNKNOWN').toUpperCase();
  const reference = String(item.referenceType || '').replaceAll('_', '').toUpperCase();
  const description = String(item.description || '');
  if (reference === 'PAYMENTATTEMPT') {
    if (type === 'PAYMENT_RECEIVED' && description.startsWith('Buyer-funded processor fee collected for ')) return 'Fee collected';
    if (type === 'PROVIDER_FEE' && description.startsWith('Buyer-funded processor fee retained for ')) return 'Processor fee retained';
  }
  return type.toLowerCase().replaceAll('_', ' ').replace(/^./, (char) => char.toUpperCase());
}

function actualAmount(item: Movement) {
  const value = item.totalAmount;
  const currency = String(item.currency || '').trim().toUpperCase();
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || !/^[A-Z]{3}$/.test(currency)) return 'Unavailable';
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
  } catch {
    return 'Unavailable';
  }
}

/** Ledger movements describe distinct activity, not a payment or balance total. */
export default function LedgerMovementAmounts({ items }: { items: readonly Movement[] }) {
  const groups = new Map<string, { label: string; currency: string; entries: Movement[] }>();
  for (const item of items) {
    const label = movementLabel(item);
    const currency = String(item.currency || '').trim().toUpperCase();
    const key = JSON.stringify([item.type, label, currency]);
    const group = groups.get(key);
    if (group) group.entries.push(item);
    else groups.set(key, { label, currency, entries: [item] });
  }
  const multipleCurrencies = new Set(Array.from(groups.values()).map((group) => group.currency)).size > 1;
  return (
    <dl aria-label="Ledger movement amounts" className="space-y-1 min-w-0">
      {Array.from(groups.entries()).map(([key, group]) => (
        <div key={key} className="flex flex-wrap items-baseline justify-end gap-x-2">
          <dt className="text-xs text-theme-secondary text-right">{group.label}{multipleCurrencies && group.currency ? ` (${group.currency})` : ''}</dt>
          <dd className="text-sm font-semibold tabular-nums text-theme text-right">
            {group.entries.length === 1 ? actualAmount(group.entries[0]) : `${group.entries.length} entries · see activity`}
          </dd>
        </div>
      ))}
    </dl>
  );
}
