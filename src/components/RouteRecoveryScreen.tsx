
/** Eager, theme-aware fallback: the reload may be blocked or delayed by the browser. */
export default function RouteRecoveryScreen() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[color:var(--surface-primary)] px-6 text-center text-theme">
      <div className="max-w-sm space-y-3" role="status" aria-live="polite">
        <h1 className="text-base font-semibold">Updating ARU…</h1>
        <p className="text-sm text-theme-secondary">We are refreshing this screen. If it does not return, reload to continue.</p>
        <button type="button" onClick={() => window.location.reload()}
          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white">Reload screen</button>
      </div>
    </main>
  );
}
