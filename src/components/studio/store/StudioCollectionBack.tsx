export default function StudioCollectionBack({ onClick, label = 'Back to collections', iconOnly = false }: { onClick: () => void; label?: string; iconOnly?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={iconOnly ? label : undefined}
      className={iconOnly
        ? "grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2"
        : "surface-control surface-interactive-hover inline-flex min-h-10 items-center gap-2 rounded-xl border border-theme px-3 py-2 text-sm font-semibold text-theme focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"}
    >
      <span aria-hidden="true">👈</span>
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
