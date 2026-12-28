// Decides, request by request, what the live SIT runner may send.
// Pure functions only, so the rules can be tested without a browser or network.

export const SITE_ORIGIN = 'https://weaz.me';
export const API_ORIGIN = 'https://api.weaz.me';
const SIT_HOSTS = new Set(['weaz.me', 'api.weaz.me']);
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PASSIVE_TYPES = new Set(['image', 'media', 'font']);

// Reads that act on something when they are opened. Never requested.
const ACTING_READS = [
  /^\/auth\/(app-link|verify-email)(\/|$)/,
  /^\/dev-tools(\/|$)/,
  /\/data-export(\/|$)/,
  /^\/payment\/attempts\/[^/]+\/(status|recovery)/,
];

// Never sent by any flow, even one that is allowed to write.
export const FORBIDDEN_WRITES = [
  /payment|payout|paystack|refund|checkout|escrow|settlement|finance|ledger|wallet|commission|subscription|saved-cards/i,
  /^\/admin(\/|$)/i,
  /^\/auth\/(?!refresh$)/i,
  /\/(staff|role|permissions|verification|disputes|status|progress-stage|accept|cancel|confirm-delivery|extension-requests)(\/|$)/i,
  /^\/store\/(open|close|policies|profile|settings|working-hours|payment-account|content-policy|cart)(\/|$)/i,
  /^\/(brands|users|user|notifications|legal|sensitive|orders|custom-orders|messaging|reviews|bag|uploads)(\/|$)/i,
  /\/(permanent|submit|republish-request|bulk)(\/|$)/i,
];

// The app sends these as POST but they only read.
const READING_POSTS = [
  /^\/(custom-orders|orders)\/messages\/summaries$/,
  /^\/brands\/[^/]+\/(custom-orders|orders)\/messages\/summaries$/,
  /^\/custom-orders\/queue\/summaries$/,
  /^\/brands\/patches\/check\/batch$/,
  /^\/saved\/check\/batch$/,
  /^\/uploads\/public-urls$/,
];

// Background writes the app makes just because a page is open: view counts,
// read receipts, preference sync. Answered locally so SIT data does not move.
const BACKGROUND_WRITES = [
  /^\/market\/signals\/batch$/,
  /^\/users\/[^/]+\/profile-photo-view$/,
  /\/messages\/read$/,
  /^\/messaging\/threads\/[^/]+\/read$/,
  /^\/notifications\/([^/]+\/read|mark-all-read)$/,
  /^\/users\/me\/preferences$/,
];

export function parseSitUrl(input) {
  let url;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'wss:') return null;
  if (url.username || url.password || url.port) return null;
  return SIT_HOSTS.has(url.hostname) ? url : null;
}

export function assertSitUrl(input) {
  const url = parseSitUrl(input);
  if (!url) throw new Error('Refused: this runner only opens weaz.me and api.weaz.me.');
  return url;
}

const block = (reason) => ({ action: 'block', reason });
const allow = (reason) => ({ action: 'allow', reason });

/**
 * @param {{url:string, method:string, resourceType?:string}} request
 * @param {{take:(method:string, path:string)=>boolean}} [permits] one-shot write permits
 */
export function decide(request, permits) {
  const method = String(request.method || 'GET').toUpperCase();
  const raw = String(request.url);
  if (/^(data|blob|about):/i.test(raw)) return allow('inline');
  const url = parseSitUrl(raw);
  if (!url) {
    // Product photos live on the SIT media bucket. Pictures and fonts may load
    // so a page looks the way a person sees it; nothing else may leave SIT.
    if (method === 'GET' && /^https:/i.test(raw) && PASSIVE_TYPES.has(request.resourceType ?? '')) return allow('picture');
    return block('host');
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (url.hostname === 'weaz.me') return READ_METHODS.has(method) ? allow('site') : block('site-write');
  if (READ_METHODS.has(method)) return ACTING_READS.some((rule) => rule.test(path)) ? block('acting-read') : allow('read');
  if (path === '/socket.io') return allow('socket');
  if (method === 'POST' && path === '/auth/refresh') return allow('session');
  if (method === 'POST' && READING_POSTS.some((rule) => rule.test(path))) return allow('reading-post');
  if (BACKGROUND_WRITES.some((rule) => rule.test(path))) return { action: 'stub', reason: 'background' };
  if (FORBIDDEN_WRITES.some((rule) => rule.test(path))) return block('forbidden');
  if (permits?.take(method, path)) return allow('permitted');
  return block('write');
}

/** Permits are exact and used once, so one approved write can never become two. */
export function createPermits() {
  const open = new Map();
  const key = (method, path) => `${method.toUpperCase()} ${path}`;
  return {
    grant(method, path) {
      if (FORBIDDEN_WRITES.some((rule) => rule.test(path))) throw new Error(`Refused: ${method} ${path} is never allowed.`);
      open.set(key(method, path), (open.get(key(method, path)) ?? 0) + 1);
    },
    take(method, path) {
      const left = open.get(key(method, path)) ?? 0;
      if (left < 1) return false;
      open.set(key(method, path), left - 1);
      return true;
    },
    clear() { open.clear(); },
  };
}
