import { toast } from 'sonner';

export function isInternalAdminUserId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function AdminReissueIdentityReference({ authorized, actorId, targetId }: {
  authorized: boolean; actorId: string | null; targetId: string | null;
}) {
  if (!authorized) return null;
  if (!isInternalAdminUserId(actorId) || !isInternalAdminUserId(targetId) || actorId === targetId)
    return <p role="status" className="mt-2 text-xs">The two internal user IDs could not be verified. Reopen the account before proceeding.</p>;

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Internal user ID copied');
    } catch {
      toast.error('Unable to copy. You can select the displayed ID instead.');
    }
  }

  return <section aria-label="Internal reissue user IDs" className="mt-3 space-y-2">
    <p className="text-xs text-gray-600 dark:text-gray-300">Use the internal IDs below, not the profile UID. Copy and paste each into its matching confirmation field.</p>
    <dl className="space-y-2">
      {[
        { label: 'Your SuperAdmin internal user ID', id: actorId },
        { label: 'Target admin internal user ID', id: targetId },
      ].map(({ label, id }) => <div key={label} className="flex flex-wrap items-center gap-2">
        <dt className="text-xs font-semibold">{label}</dt>
        <dd><code className="select-all break-all text-xs">{id}</code></dd>
        <button type="button" className="text-xs font-semibold text-primary underline"
          aria-label={`Copy ${label}`} onClick={() => void copy(id)}>Copy</button>
      </div>)}
    </dl>
  </section>;
}
