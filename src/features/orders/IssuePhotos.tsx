import { useRef } from 'react';
import { MAX_ISSUE_PHOTOS } from './reportIssue';

/** Picks the photos that go with a problem report. */
export function IssuePhotos({ photos, onChange, busy, seller }: {
  photos: File[];
  onChange: (update: (current: File[]) => File[]) => void;
  busy: boolean;
  /** Who else sees the photos: "the maker" or "the brand". */
  seller: string;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return <div>
    <input ref={picker} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
      aria-label="Photos of the problem"
      onChange={(event) => {
        const chosen = Array.from(event.target.files ?? []);
        event.target.value = '';
        onChange((current) => [...current, ...chosen].slice(0, MAX_ISSUE_PHOTOS));
      }} />
    <button type="button" disabled={busy || photos.length >= MAX_ISSUE_PHOTOS} onClick={() => picker.current?.click()}
      className="min-h-11 rounded-full bg-gray-100 px-4 text-sm font-semibold disabled:opacity-60 dark:bg-white/10">
      Add photos
    </button>
    <span className="ml-3 text-xs text-gray-600 dark:text-gray-300">{photos.length} of {MAX_ISSUE_PHOTOS}</span>
    {photos.length > 0 && <ul className="mt-2 space-y-1 text-sm">
      {photos.map((photo, index) => <li key={`${photo.name}-${photo.lastModified}-${index}`} className="flex min-w-0 items-center justify-between gap-3">
        <span className="min-w-0 truncate">{photo.name}</span>
        <button type="button" disabled={busy} aria-label={`Remove ${photo.name}`} className="min-h-9 shrink-0 font-semibold"
          onClick={() => onChange((current) => current.filter((_, at) => at !== index))}>Remove</button>
      </li>)}
    </ul>}
    <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">The photos also go in your conversation with {seller}, where ARU can see them.</p>
  </div>;
}
