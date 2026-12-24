type StudioListPaginationProps = {
  page: number;
  pageSize: number;
  total: number | null;
  visible: number;
  label: string;
  plural: string;
  pending?: boolean;
  unavailable?: boolean;
  grouped?: boolean;
  stableControls?: boolean;
  hasNextPage?: boolean;
  onPage: (page: number) => void;
};

export const parseStudioPage = (value: string | null) => {
  const page = Number(value ?? 1);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};
const quantity = (value: number, label: string, plural: string) => `${value} ${value === 1 ? label : plural}`;

export default function StudioListPagination({ page, pageSize, total, visible, label, plural, pending, unavailable, grouped, stableControls, hasNextPage, onPage }: StudioListPaginationProps) {
  const lastPage = total === null ? null : Math.ceil(total / pageSize);
  const canNext = hasNextPage ?? (lastPage !== null && page < lastPage);
  const first = (page - 1) * pageSize + 1;
  const last = first + visible - 1;
  const summary = pending ? `Loading ${plural}…` : unavailable ? `Could not load ${plural}.` : total === 0 ? `0 ${plural}`
    : visible === 0 ? `No ${plural} on this page`
    : grouped ? `${quantity(visible, label, plural)} shown · ${total === null ? 'Total unavailable' : quantity(total, label, plural) + ' before grouping'}`
    : total !== null && last <= total ? `Showing ${first === last ? first : `${first}–${last}`} of ${quantity(total, label, plural)}`
    : `${quantity(visible, label, plural)} shown`;
  const canPrev = page > 1;
  const controlClass = 'min-h-11 rounded-xl border border-border/40 px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-45';
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 text-sm text-theme-secondary" aria-busy={pending || undefined}>
      <p role="status" className="min-w-0 break-words">{summary}</p>
      {stableControls || canPrev || canNext || Boolean(lastPage) ? (
        <nav aria-label={`${plural} pagination`} className="flex min-w-0 flex-wrap items-center gap-2">
          <button type="button" className={controlClass} disabled={!canPrev || pending} onClick={() => onPage(page - 1)}>Previous</button>
          <span>{lastPage && page <= lastPage && !pending && !unavailable ? `Page ${page} of ${lastPage}` : `Page ${page}`}</span>
          <button type="button" className={controlClass} disabled={!canNext || pending || unavailable} onClick={() => onPage(page + 1)}>Next</button>
        </nav>
      ) : null}
    </div>
  );
}
