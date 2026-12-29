// Browser sessions. One private Chrome profile per role, kept under .tmp (git-ignored).
// A real profile matters: SIT swaps the sign-in cookie on every refresh and ends
// the whole session if an old copy is reused, so a saved cookie file would sign
// the person out. The profile always holds the newest one.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_ORIGIN, SITE_ORIGIN, assertSitUrl, createPermits, decide, parseSitUrl } from './guard.mjs';
import { unwrap } from './checks.mjs';

export const ROLES = {
  shopper: { home: '/profile', matches: (p) => p.type !== 'BRAND' && !/admin/i.test(p.role ?? '') },
  brand: { home: '/studio', matches: (p) => p.type === 'BRAND' && !/admin/i.test(p.role ?? '') },
  admin: { home: '/admin', matches: (p) => /admin/i.test(p.role ?? '') },
};

export class BlockedError extends Error {
  constructor(message) { super(message); this.name = 'BlockedError'; }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The wait between page opens. ARU_LIVE_GAP makes it longer when other windows on
 * this network use SIT too: 12 and 12000 both mean twelve seconds. Never below one.
 */
export function pageGapMs(value = process.env.ARU_LIVE_GAP) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 1000;
  return Math.min(60_000, Math.max(1000, number < 1000 ? number * 1000 : number));
}

/** Spaces page opens and caps how many run at once, across every role. */
export function createPacer({ atOnce = 4, gapMs = pageGapMs() } = {}) {
  let running = 0; let last = 0; const waiting = [];
  return async function paced(task) {
    if (running >= atOnce) await new Promise((resolve) => waiting.push(resolve));
    running += 1;
    try {
      const wait = Math.max(0, last + gapMs - Date.now());
      last = Date.now() + wait;
      if (wait) await sleep(wait);
      return await task();
    } finally { running -= 1; waiting.shift()?.(); }
  };
}

async function loadPlaywright() {
  for (const name of ['@playwright/test', 'playwright']) {
    try { const module = await import(name); const chromium = module.chromium ?? module.default?.chromium; if (chromium) return chromium; } catch { /* try the next one */ }
  }
  throw new Error('Playwright is missing. Run "npm ci" in the project folder first.');
}

const RENEW = '/auth/refresh';
const RENEWAL_LASTS_MS = 10 * 60_000;

/** When the access token in a renewal answer stops working, or null if it does not say. */
export function tokenEnds(body) {
  try {
    const token = unwrap(JSON.parse(body)).accessToken;
    const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch { return null; }
}

/**
 * The app renews its session on every full page load, signed out or not, and SIT
 * allows ten renewals a minute for everything on one network address. One page
 * per role renews for real; the others get the same answer until it ages. This
 * also keeps a run from using up the allowance of other open windows.
 */
export function createRenewals({ now = Date.now, lastsMs = RENEWAL_LASTS_MS } = {}) {
  let current = null;
  return {
    /** `send` makes the real call and gives {status, body}, or null if it got no answer. */
    async share(send) {
      if (!current || now() > current.until) {
        const mine = { until: Infinity };
        mine.answer = Promise.resolve().then(send).catch(() => null).then((answer) => {
          const keep = answer && (answer.status === 200 || answer.status === 401);
          if (keep) mine.until = Math.min(now() + lastsMs, (tokenEnds(answer.body) ?? Infinity) - 60_000); else if (current === mine) current = null;
          return answer;
        });
        current = mine;
        return { first: true, answer: await mine.answer };
      }
      const answer = await current.answer;
      // The page that asked first may have closed too soon. Then the next one asks.
      return answer ? { first: false, answer } : this.share(send);
    },
    forget() { current = null; },
  };
}

/**
 * Counts real renewals across every runner on this computer, because SIT counts
 * them for the whole network address. It stays at half of what SIT allows.
 */
export function createAllowance(file, { perMinute = 5, now = Date.now, wait = sleep } = {}) {
  const spent = () => { try { return JSON.parse(readFileSync(file, 'utf8')).filter((at) => now() - at < 60_000); } catch { return []; } };
  const note = () => writeFileSync(file, JSON.stringify([...spent(), now()]));
  return {
    note,
    /** Waits before a window opens, never in the middle of a page load. */
    async take() {
      while (spent().length >= perMinute) await wait(Math.min(60_000, spent()[0] + 60_100 - now()));
      note();
    },
  };
}

/** Installed Chrome first, then Edge (always on Windows), then a Playwright browser. */
async function launch(start, options) {
  const custom = process.env.ARU_TEST_CHROMIUM_PATH;
  if (custom) return start({ ...options, executablePath: custom });
  let failure;
  for (const channel of ['chrome', 'msedge', undefined]) {
    try { return await start({ ...options, channel }); } catch (error) {
      failure = error;
      if (/ProcessSingleton|already (running|in use)|profile/i.test(error.message)) throw new BlockedError('This sign-in is open in another window. Close the other run or sign-in window first.');
    }
  }
  throw new Error(`No browser could be started. Install Google Chrome. (${String(failure?.message).split('\n')[0]})`);
}

export async function createSessions({ home, show = false, pace = createPacer(), transport = null, renewalsPerMinute = 5 }) {
  const chromium = await loadPlaywright();
  const profileDir = (role) => join(home, 'profiles', role);
  const open = new Map();
  mkdirSync(home, { recursive: true });
  const allowance = createAllowance(join(home, 'renewals.json'), { perMinute: renewalsPerMinute });
  const common = { headless: !show, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', locale: 'en-NG', timezoneId: 'Africa/Lagos' };

  async function protect(context, state) {
    await context.route('**/*', async (route) => {
      const request = route.request();
      const facts = { url: request.url(), method: request.method(), resourceType: request.resourceType() };
      const verdict = decide(facts, state.permits);
      const pass = () => (transport ? transport(state.role)(route) : route.continue());
      if (verdict.action === 'allow' && facts.method === 'POST' && new URL(facts.url).pathname === RENEW) {
        const { first, answer } = await state.renewals.share(async () => {
          if (state.paid) state.paid = false; else allowance.note();
          await pass();
          const response = await request.response();
          return response && { status: response.status(), body: await response.text() };
        });
        if (first) return undefined;
        return route.fulfill({ status: answer.status, contentType: 'application/json', headers: { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true' }, body: answer.body });
      }
      if (verdict.action === 'allow') return pass();
      if (verdict.action === 'stub') {
        state.stubbed += 1;
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true' }, body: '{"statusCode":200,"message":"Success","data":{}}' });
      }
      if (verdict.reason !== 'host') {
        const path = new URL(facts.url).pathname;
        state.blocked.push({ method: facts.method, path, page: request.frame()?.url?.() ?? '' });
      }
      return route.abort('blockedbyclient');
    });
    await context.routeWebSocket((url) => !parseSitUrl(url.href), (socket) => socket.close());
    if (transport) await context.routeWebSocket((url) => Boolean(parseSitUrl(url.href)), (socket) => socket.close());
    context.on('request', (request) => {
      if (!request.url().startsWith(`${API_ORIGIN}/`)) return;
      const header = request.headers().authorization;
      if (header) state.token = header.replace(/^Bearer\s+/i, '');
    });
    context.on('response', (response) => {
      if (response.url().startsWith(`${API_ORIGIN}/`) && response.status() === 429) state.rateLimited += 1;
    });
  }

  async function start(role) {
    if (role !== 'guest' && !process.env[`ARU_LIVE_CDP_${role.toUpperCase()}`] && !existsSync(profileDir(role))) throw new BlockedError(`Not signed in as ${role}. Run: node scripts/live-sit/run.mjs signin ${role}`);
    await allowance.take();
    const state = { role, paid: true, token: null, profile: null, permits: createPermits(), renewals: createRenewals(), blocked: [], stubbed: 0, rateLimited: 0 };
    let context; let browser = null;
    // A demo window that is already open on this computer can lend its sign-in:
    // ARU_LIVE_CDP_ADMIN=47313 uses the window listening on that local port.
    const port = Number(process.env[`ARU_LIVE_CDP_${role.toUpperCase()}`]) || null;
    if (port) {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => { throw new BlockedError(`The open ${role} window did not answer on port ${port}.`); });
      [context] = browser.contexts();
    } else if (role === 'guest') {
      const { viewport, serviceWorkers, locale, timezoneId } = common;
      browser = await launch((options) => chromium.launch(options), { headless: common.headless });
      context = await browser.newContext({ viewport, serviceWorkers, locale, timezoneId });
    } else {
      context = await launch((options) => chromium.launchPersistentContext(profileDir(role), options), common);
    }
    await protect(context, state);
    const session = { role, state, context, close: async () => {
      if (!port) { await context.close(); await browser?.close(); return; }
      // The window belongs to someone else: take the rules off, close only our own page, let go.
      await context.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
      await session.anchor?.close().catch(() => {});
      await browser.close().catch(() => {});
    } };
    Object.assign(session, tools(session, pace));
    const anchor = (port ? null : context.pages()[0]) ?? await context.newPage();
    session.anchor = anchor;
    try {
      await anchor.goto(`${SITE_ORIGIN}${role === 'guest' ? '/legal' : ROLES[role].home}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    } catch (error) {
      await session.close();
      throw new BlockedError(`weaz.me did not open from this computer (${error.message.match(/net::\w+/)?.[0] ?? 'no answer'}).`);
    }
    if (role !== 'guest') {
      for (let i = 0; i < 40 && !state.token; i += 1) await sleep(500);
      const answer = state.token ? await session.get('/auth/profile') : null;
      if (answer?.status !== 200) { await session.close(); throw new BlockedError(`The ${role} sign-in has ended. Run: node scripts/live-sit/run.mjs signin ${role}`); }
      state.profile = unwrap(answer.body);
      if (!ROLES[role].matches(state.profile)) { await session.close(); throw new BlockedError(`The saved ${role} sign-in belongs to another kind of account. Sign in again.`); }
    }
    return session;
  }

  return {
    async get(role) {
      if (!open.has(role)) open.set(role, start(role));
      return open.get(role);
    },
    async closeAll() {
      for (const pending of open.values()) await pending.then((session) => session.close()).catch(() => {});
      open.clear();
    },
    signOut(role) { rmSync(profileDir(role), { recursive: true, force: true }); },
    /** A visible window that a person signs in to. Nothing typed is read or kept. */
    async signIn(role, { waitMs = 15 * 60_000, say = console.log } = {}) {
      mkdirSync(profileDir(role), { recursive: true });
      const context = await launch((options) => chromium.launchPersistentContext(profileDir(role), options), { ...common, headless: false, viewport: null });
      let token = null;
      context.on('request', (request) => {
        const header = request.url().startsWith(`${API_ORIGIN}/`) && request.headers().authorization;
        if (header) token = header;
      });
      try {
        const page = context.pages()[0] ?? await context.newPage();
        await page.goto(`${SITE_ORIGIN}/login`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        say(`Sign in as the test ${role} in the window that opened. It closes by itself.`);
        const until = Date.now() + waitMs;
        while (Date.now() < until && context.pages().length) {
          await sleep(1500);
          const current = context.pages().find((item) => item.url().startsWith(SITE_ORIGIN));
          if (!token || !current) continue;
          const profile = await current.evaluate(async ([api, auth]) => {
            const response = await fetch(`${api}/auth/profile`, { headers: { Authorization: auth }, credentials: 'include' });
            return response.ok ? response.json() : null;
          }, [API_ORIGIN, token]).catch(() => null);
          if (!profile) continue;
          const account = unwrap(profile);
          if (ROLES[role].matches(account)) { await sleep(1500); return true; }
          say(`That account is not a ${role}. Sign out in the window and use the ${role} test account.`);
          token = null;
        }
        return false;
      } finally { await context.close().catch(() => {}); }
    },
  };
}

const CRASH = /Something Went Wrong|Connection Lost|ARU has been updated|\bServer Error\b|Unexpected Application Error/i;

function tools(session, pace) {
  const { state } = session;

  async function send(method, path, { body, anonymous = false, headers = {} } = {}) {
    assertSitUrl(`${API_ORIGIN}${path}`);
    return session.anchor.evaluate(async (call) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30_000);
      try {
        const response = await fetch(call.url, {
          method: call.method, signal: controller.signal, redirect: 'error', cache: 'no-store',
          credentials: call.anonymous ? 'omit' : 'include',
          headers: { Accept: 'application/json', ...(call.body ? { 'Content-Type': 'application/json' } : {}), ...(call.token && !call.anonymous ? { Authorization: `Bearer ${call.token}` } : {}), ...call.headers },
          body: call.body ? JSON.stringify(call.body) : undefined,
        });
        const text = await response.text();
        let parsed = null; try { parsed = JSON.parse(text); } catch { parsed = text; }
        return { status: response.status, body: parsed };
      } catch (error) { return { status: 0, body: null, error: String(error?.name ?? error) }; } finally { clearTimeout(timer); }
    }, { url: `${API_ORIGIN}${path}`, method, body, anonymous, headers, token: state.token });
  }

  async function get(path, options = {}) {
    let answer = await send('GET', path, options);
    if (answer.status === 401 && state.role !== 'guest' && !options.anonymous && !options.expectDenied) {
      // Let the app renew its own session, then read once more. Only reads repeat.
      state.token = null;
      state.renewals.forget();
      await session.anchor.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
      for (let i = 0; i < 20 && !state.token; i += 1) await sleep(500);
      answer = await send('GET', path, options);
    }
    if (answer.status === 429) throw new BlockedError('SIT asked for fewer requests (429). Run this flow again in a minute.');
    if (answer.status === 0 || answer.status >= 502) throw new BlockedError(`SIT did not answer ${path.split('?')[0]} (${answer.status || answer.error}).`);
    return answer;
  }

  /** Reads that must succeed for the flow to mean anything. */
  async function read(path) {
    const answer = await get(path);
    if (answer.status !== 200) throw new BlockedError(`GET ${path.split('?')[0]} answered ${answer.status}.`);
    return unwrap(answer.body);
  }

  async function settle(page, inflight) {
    let calm = 0;
    for (let i = 0; i < 60 && calm < 3; i += 1) {
      await sleep(400);
      const drawn = await page.evaluate(() => (document.body?.innerText ?? '').trim().length > 20).catch(() => false);
      calm = drawn && inflight.count <= 0 ? calm + 1 : 0;
    }
    return calm >= 3;
  }

  /** Opens a page the way a person would, waits for it to settle, runs `use`. */
  async function visit(path, use, { width = 1280, height = 900, breakReads = null, mayEndAtSignIn = false, watchFor = null, slowRenewalMs = 0, pretend = null, plant = null } = {}) {
    assertSitUrl(`${SITE_ORIGIN}${path}`);
    return pace(async () => {
      const page = await session.context.newPage();
      const inflight = { count: 0 };
      const api = (request) => request.url().startsWith(`${API_ORIGIN}/`) && !request.url().includes('/socket.io');
      page.on('request', (request) => { if (api(request)) inflight.count += 1; });
      const done = (request) => { if (api(request)) inflight.count -= 1; };
      page.on('requestfinished', done); page.on('requestfailed', done);
      const failures = []; const refused = [];
      page.on('response', (response) => { if (api(response) && response.status() >= 500) failures.push(`${response.status()} ${new URL(response.url()).pathname}`); if (api(response) && response.status() === 400) refused.push(new URL(response.url()).pathname); });
      try {
        await page.setViewportSize({ width, height });
        // Pretends that the service failed for matching calls. Nothing reaches SIT.
        if (breakReads) await page.route((url) => url.origin === API_ORIGIN && breakReads.test(url.pathname), (route) => route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true' }, body: '{"statusCode":500,"message":"Planted failure"}' }));
        // Answers one read with a pretend body, for a case the live data does not have. Nothing reaches SIT.
        if (pretend) await page.route((url) => url.origin === API_ORIGIN && url.pathname in pretend, (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': SITE_ORIGIN, 'access-control-allow-credentials': 'true' }, body: JSON.stringify(pretend[new URL(route.request().url()).pathname]) }) : route.fallback()));
        // Puts lists into the browser's own storage for this visit. They are taken out again below.
        if (plant) await page.addInitScript((lists) => { if (window.top === window) for (const [key, rows] of Object.entries(lists)) localStorage.setItem(key, JSON.stringify([...JSON.parse(localStorage.getItem(key) || '[]').filter((row) => !String(row?.queueId).startsWith('live-check')), ...rows])); }, plant);
        // Notes whether a control with these exact words is ever on screen, even for a moment.
        if (watchFor) await page.addInitScript((words) => {
          window.liveCheckSaw = false;
          setInterval(() => { window.liveCheckSaw ||= [...document.querySelectorAll('button, a')].some((item) => item.offsetParent && item.innerText.trim() === words); }, 60);
        }, watchFor);
        // Keeps the app waiting for its session, as on a slow line.
        if (slowRenewalMs) await page.route((url) => url.origin === API_ORIGIN && url.pathname === RENEW, async (route) => { await sleep(slowRenewalMs); await route.fallback(); });
        await page.goto(`${SITE_ORIGIN}${path}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        let settled = await settle(page, inflight);
        let text = await page.evaluate(() => document.body.innerText);
        if (/ARU has been updated|Connection Lost/i.test(text)) {
          await page.reload({ waitUntil: 'domcontentloaded' });
          settled = await settle(page, inflight);
          text = await page.evaluate(() => document.body.innerText);
        }
        if (/verify you are human|just a moment|checking your browser/i.test(text)) throw new BlockedError('The site showed a human check. Open weaz.me in this browser yourself.');
        if (!parseSitUrl(page.url())) throw new BlockedError('The page left weaz.me.');
        if (state.role !== 'guest' && !mayEndAtSignIn && new URL(page.url()).pathname.startsWith('/login')) throw new BlockedError(`The ${state.role} sign-in ended during the run. Run: node scripts/live-sit/run.mjs signin ${state.role}`);
        const view = {
          page, settled, text, failures, refused,
          path: new URL(page.url()).pathname,
          location: page.url().slice(SITE_ORIGIN.length),
          title: await page.title(),
          saw: watchFor ? await page.evaluate(() => window.liveCheckSaw) : null,
          crashed: CRASH.test(text) ? text.match(CRASH)[0] : null,
        };
        if (state.rateLimited) { state.rateLimited = 0; throw new BlockedError('SIT asked for fewer requests (429). Run this flow again in a minute.'); }
        return await use(view);
      } finally {
        if (plant) await page.evaluate((keys) => {
          for (const key of keys) {
            const rest = JSON.parse(localStorage.getItem(key) || '[]').filter((row) => !String(row?.queueId).startsWith('live-check'));
            if (rest.length) localStorage.setItem(key, JSON.stringify(rest)); else localStorage.removeItem(key);
          }
        }, Object.keys(plant)).catch(() => {});
        await page.close().catch(() => {});
      }
    });
  }

  return { get, read, send, visit };
}

/** Visible text, controls and pictures that end past the right edge. */
export function pastRightEdge() {
  const width = document.documentElement.clientWidth;
  const scrolls = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth) return true;
      if (style.position === 'fixed' && node.getBoundingClientRect().left >= width) return true;
      if (node.getAttribute('aria-hidden') === 'true' || style.visibility === 'hidden' || style.opacity === '0') return true;
    }
    return false;
  };
  const found = [];
  if (document.documentElement.scrollWidth > width + 1) found.push(`page is ${document.documentElement.scrollWidth - width}px too wide`);
  for (const element of document.querySelectorAll('button, a, img, input, h1, h2, h3, p, span, li')) {
    const box = element.getBoundingClientRect();
    if (box.width < 4 || box.height < 4 || box.right <= width + 1 || box.left >= width) continue;
    if (/^(P|SPAN|LI)$/.test(element.tagName) && !element.textContent.trim()) continue;
    if (scrolls(element)) continue;
    found.push(`${element.tagName.toLowerCase()} ends ${Math.round(box.right - width)}px past the edge`);
    if (found.length > 5) break;
  }
  return found;
}

/** Texts, hints included, whose contrast is below `limit`. 1.6 is hidden, 4.5 is the least for small text. */
export function unreadableText(where) {
  const [rootSelector, limit] = Array.isArray(where) ? where : [where, 1.6];
  const canvas = document.createElement('canvas'); canvas.width = 1; canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true }); const known = new Map();
  const rgba = (colour) => {
    if (!known.has(colour)) { pen.clearRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; known.set(colour, [r, g, b, a / 255]); }
    return known.get(colour);
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const behind = (element) => {
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      const colour = rgba(style.backgroundColor);
      if (colour[3] > 0) layers.push(colour);
      if (colour[3] >= 0.99) break;
    }
    return layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
  };
  const light = (colour) => { const [r, g, b] = colour.map((part) => { const v = part / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const found = [];
  for (const element of (document.querySelector(rootSelector) ?? document.body).querySelectorAll('*')) {
    const hint = element.placeholder && !element.value ? element.placeholder : '';
    // Typed words are never written down, only that they were there.
    const typed = !hint && /^(text|search|email|textarea)$/.test(element.type ?? '') && element.value ? `Typed in ${element.placeholder || 'a field'}` : '';
    const words = hint || typed || [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent.trim()).join(' ').trim();
    if (!words || !element.offsetParent) continue;
    const base = behind(element); if (!base) continue;
    const front = over(rgba(getComputedStyle(element, hint ? '::placeholder' : undefined).color), base);
    const [a, b] = [light(front), light(base)].sort((x, y) => y - x);
    if ((a + 0.05) / (b + 0.05) < limit) found.push(words.slice(0, 40));
  }
  return found;
}
