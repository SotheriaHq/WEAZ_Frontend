import { toast } from 'sonner';
import { canonicalProfileUid } from '@/utils/userUid';
export { isProfileUid } from '@/utils/userUid';

export function AdminReissueIdentityReference({ authorized, actorUid, targetUid }: {
  authorized: boolean; actorUid: string | null; targetUid: string | null;
}) {
  if (!authorized) return null;
  const canonicalActor = canonicalProfileUid(actorUid);
  const canonicalTarget = canonicalProfileUid(targetUid);
  if (!canonicalActor || !canonicalTarget || canonicalActor === canonicalTarget)
    return <p role="status" className="mt-2 text-xs">The two profile UIDs could not be verified. Reopen the account before proceeding.</p>;

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Profile UID copied');
    } catch {
      toast.error('Unable to copy. You can select the displayed UID instead.');
    }
  }

  return <section aria-label="Profile UIDs for password reissue" className="mt-3 space-y-2">
    <p className="text-xs text-gray-600 dark:text-gray-300">Use your profile UID and this Admin’s profile UID. Copy and paste each into its matching confirmation field.</p>
    <dl className="space-y-2">
      {[
        { label: 'Your SuperAdmin profile UID', id: canonicalActor },
        { label: 'Target Admin profile UID', id: canonicalTarget },
      ].map(({ label, id }) => <div key={label} className="flex flex-wrap items-center gap-2">
        <dt className="text-xs font-semibold">{label}</dt>
        <dd><code className="select-all break-all text-xs">{id}</code></dd>
        <button type="button" className="text-xs font-semibold text-primary underline"
          aria-label={`Copy ${label}`} onClick={() => void copy(id)}>Copy</button>
      </div>)}
    </dl>
  </section>;
}
