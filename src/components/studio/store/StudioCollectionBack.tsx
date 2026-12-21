export default function StudioCollectionBack({ onClick, label = 'Back to collections' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-control surface-interactive-hover inline-flex min-h-10 items-center gap-2 rounded-xl border border-theme px-3 py-2 text-sm font-semibold text-theme focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
    >
      <span aria-hidden="true">👈</span>
      <span>{label}</span>
    </button>
  );
}
