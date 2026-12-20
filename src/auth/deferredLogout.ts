type Revocation = { proof: string; expires: number };

const prefix = 'aru:logout:pending:';
const active = new Map<string, Revocation>();
const pending = new Map<string, Revocation>();
let flushPromise: Promise<void> | undefined;

const valid = (value: Partial<Revocation> | null): value is Revocation =>
  !!value && typeof value.proof === 'string' && value.proof.length > 0 &&
  value.proof.length <= 512 && typeof value.expires === 'number' &&
  Number.isFinite(value.expires) && value.expires > Date.now();

export const rememberLogoutProof = (identity: string | null, payload: {
  logoutRevocationProof?: string;
  logoutRevocationExpiresAt?: string;
} | null | undefined) => {
  if (!identity || !payload?.logoutRevocationProof) return;
  const next = { proof: payload.logoutRevocationProof, expires: Date.parse(payload.logoutRevocationExpiresAt ?? '') };
  if (!valid(next)) return;
  active.set(identity, next);
  while (active.size > 12) active.delete(active.keys().next().value!);
};

export const stageWebLogout = (identity: string | null) => {
  if (!identity) return false;
  const value = active.get(identity);
  active.delete(identity);
  if (!value || !valid(value)) return false;
  const key = prefix + identity;
  pending.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  return true;
};

const remove = (key: string, value: Revocation) => {
  if (pending.get(key)?.proof === value.proof) pending.delete(key);
  try {
    const raw = localStorage.getItem(key);
    if (raw && JSON.parse(raw)?.proof === value.proof) localStorage.removeItem(key);
  } catch {}
};

const staged = () => {
  const items = new Map(pending);
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) ?? 'null') as Revocation | null;
        if (valid(value)) items.set(key, value);
        else localStorage.removeItem(key);
      } catch { localStorage.removeItem(key); }
    }
  } catch {}
  return items;
};

export const flushWebLogouts = (base: string) => {
  if (flushPromise) return flushPromise;
  const work = (async () => {
    for (const [key, value] of staged()) {
      if (!valid(value)) {
        remove(key, value);
        continue;
      }
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(base.replace(/\/$/, '') + '/auth/logout/deferred', {
          method: 'POST',
          credentials: 'omit',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proof: value.proof }),
          signal: controller.signal,
        });
        if (response.ok) remove(key, value);
      } catch {} finally { clearTimeout(deadline); }
    }
  })();
  flushPromise = work;
  void work.finally(() => { if (flushPromise === work) flushPromise = undefined; });
  return work;
};

export const watchWebLogouts = (base: string) => {
  const flush = () => { if (navigator.onLine !== false) void flushWebLogouts(base); };
  const timer = window.setInterval(flush, 60_000);
  window.addEventListener('online', flush);
  window.addEventListener('focus', flush);
  flush();
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('online', flush);
    window.removeEventListener('focus', flush);
  };
};
