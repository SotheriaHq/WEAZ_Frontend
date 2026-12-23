import { useId, useRef, useState, type ReactNode } from 'react';

export function hasOrderReceipt(status?: string | null, ...records: Array<string | null | undefined>) {
  return (status === 'PAID' || status === 'REFUNDED') && records.some((record) => Boolean(record?.trim()));
}

export function OrderReceiptView({ orderCode, children }: { orderCode: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  return <>
    <button
      ref={triggerRef}
      type="button"
      aria-haspopup="dialog"
      className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2"
      onClick={() => {
        dialogRef.current?.showModal();
        setOpen(true);
      }}
    ><span aria-hidden="true">🧾</span> View receipt</button>
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-theme bg-white dark:bg-[#15141a] p-4 text-theme-primary shadow-xl backdrop:bg-black/50 sm:p-6"
      onClose={() => {
        setOpen(false);
        triggerRef.current?.focus();
      }}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold">Receipt</h2>
          <p className="mt-1 text-xs font-semibold text-primary [overflow-wrap:anywhere]">{orderCode}</p>
        </div>
        <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold text-primary" onClick={() => dialogRef.current?.close()}>Close</button>
      </div>
      {open && <div className="min-w-0 space-y-3 pt-3">{children}</div>}
    </dialog>
  </>;
}

export function OrderDetailRows({ rows }: { rows: ReadonlyArray<{ label: string; value: string; monetary?: boolean }> }) {
  return <dl className="min-w-0 divide-y divide-gray-200/60 text-sm dark:divide-white/10">
    {rows.map(({ label, value, monetary }) => <div key={label} className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-2 py-2">
      <dt className="min-w-0 text-theme-secondary [overflow-wrap:anywhere]">{label}</dt>
      <dd className={`min-w-0 text-right [overflow-wrap:anywhere] ${monetary ? 'font-bold tabular-nums text-primary' : 'text-theme-primary'}`}>{value}</dd>
    </div>)}
  </dl>;
}
