import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { SizeFitApi } from '@/api/SizeFitApi';

type Measurement = { name: string; value: string };

function readableMeasurements(input: unknown): Measurement[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return [];
  return Object.entries(input).flatMap(([key, value]) => {
    const numeric = typeof value === 'number' && Number.isFinite(value);
    const decimal = typeof value === 'string' && /^\d{1,4}(?:\.\d{1,3})?$/.test(value.trim());
    if ((!numeric && !decimal) || !/^[a-z][a-z0-9_ -]{0,63}$/i.test(key)) return [];
    return [{ name: key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' '), value: String(value).trim() }];
  });
}

export default function SharedFittingsReader({ ownerId, viewerId }: { ownerId: string; viewerId: string }) {
  const regionId = useId();
  const request = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<{ rows: Measurement[]; unit: string } | null>(null);
  const [failure, setFailure] = useState(false);

  const reset = useCallback(() => {
    request.current?.abort();
    setReady(false);
    setBusy(false);
    setOpened(null);
    setFailure(false);
  }, []);

  const checkGrant = useCallback(async () => {
    reset();
    if (ownerId === viewerId || document.hidden) return;
    const current = new AbortController();
    request.current = current;
    try {
      const result = await SizeFitApi.getShares(current.signal);
      if (current.signal.aborted) return;
      setReady(Array.isArray(result?.sharesReceived) && result.sharesReceived.some(
        (row) => row.ownerId === ownerId && row.viewerId === viewerId && row.status === 'APPROVED',
      ));
    } catch {
      if (!current.signal.aborted) setReady(false);
    }
  }, [ownerId, reset, viewerId]);

  useEffect(() => {
    void checkGrant();
    const refresh = () => { void checkGrant(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request.current?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [checkGrant]);

  const read = async () => {
    if (!ready || busy) return;
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setBusy(true);
    setFailure(false);
    try {
      const profile = await SizeFitApi.getPublicProfile(ownerId, current.signal);
      if (current.signal.aborted) return;
      if (profile?.userId !== ownerId || profile.access?.byShare !== true) {
        setReady(false);
        setOpened(null);
        return;
      }
      const unit = profile.preferredLengthUnit === 'IN' ? 'in' : profile.preferredLengthUnit === 'CM' ? 'cm' : '';
      setOpened({ rows: readableMeasurements(profile.measurements), unit });
    } catch (error) {
      if (current.signal.aborted) return;
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403 || status === 404) setReady(false);
      else setFailure(true);
      setOpened(null);
    } finally {
      if (!current.signal.aborted) setBusy(false);
    }
  };

  if (!ready) return null;

  return <section aria-label="Shared fittings" className="my-4 rounded-xl border border-black/10 p-3 dark:border-white/15">
    <button type="button" aria-expanded={Boolean(opened)} aria-controls={regionId} disabled={busy}
      className="min-h-10 rounded-md px-2 text-sm font-semibold text-primary focus-visible:outline disabled:opacity-60"
      onClick={() => opened ? setOpened(null) : void read()}>
      {busy ? 'Checking access…' : opened ? 'Hide shared fittings' : 'View shared fittings'}
    </button>
    <div id={regionId} hidden={!opened}>
      {opened && (opened.rows.length === 0 ? <p className="px-2 text-sm">No measurements have been saved.</p> : (
        <>
        {opened.unit ? <p className="px-2 text-xs text-theme-secondary">Preferred length unit: {opened.unit}</p> : null}
        <dl className="grid gap-2 p-2 sm:grid-cols-2">
          {opened.rows.map(({ name, value }, index) => <div key={name + index} className="flex min-w-0 items-start justify-between gap-2">
            <dt className="capitalize break-words text-sm">{name}</dt>
            <dd className="shrink-0 text-sm font-semibold tabular-nums">{value}</dd>
          </div>)}
        </dl>
        </>
      ))}
    </div>
    {failure ? <p role="alert" className="px-2 text-sm">Could not check shared access. Try again.</p> : null}
  </section>;
}
