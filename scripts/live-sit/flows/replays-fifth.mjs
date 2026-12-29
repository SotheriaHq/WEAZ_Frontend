// Bug replays from the live demos of 29 December (V1-1 to V1-13).
// Same rules as replays.mjs: they read, press what only opens or chooses, and send nothing.
import { unreadableText } from '../session.mjs';
import { DESKTOP, SIZED_PIECE, STORE, appears, replay, seen } from './replays.mjs';

/** Chosen things with a coloured edge: a border, a ring or an outline. Grey, black and white are not colours here. */
export function litEdges(selector) {
  const canvas = document.createElement('canvas'); canvas.width = 1; canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const coloured = (colour) => {
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return a > 25 && Math.max(r, g, b) - Math.min(r, g, b) > 40;
  };
  const lit = []; let looked = 0;
  for (const item of document.querySelectorAll(selector)) {
    const box = item.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    looked += 1;
    const style = getComputedStyle(item); const found = [];
    if (parseFloat(style.borderTopWidth) > 0 && coloured(style.borderTopColor)) found.push(`border ${style.borderTopColor}`);
    if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && coloured(style.outlineColor)) found.push(`outline ${style.outlineColor}`);
    for (const shadow of style.boxShadow === 'none' ? [] : style.boxShadow.split(/,(?![^(]*\))/)) {
      const sizes = shadow.replace(/[a-z]+\([^)]*\)/g, '').match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
      const colour = shadow.match(/[a-z]+\([^)]*\)/)?.[0];
      // A ring has no blur and a small spread. A soft shadow is not a highlight.
      if (colour && sizes[2] === 0 && sizes[3] > 0 && sizes[3] < 12 && coloured(colour)) found.push(`ring ${colour}`);
    }
    if (found.length) lit.push(`${(item.getAttribute('aria-label') ?? item.innerText ?? item.className ?? '').trim().slice(0, 30)}: ${found.join(', ')}`);
  }
  return { looked, lit };
}

const PHONE_WIDE = { width: 500, height: 900 };
const TABLET = { width: 800, height: 900 };

export default [
  replay('V1-1', 'guest', 'What you type to a brand in Gallery view can be read', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway?runwayView=gallery', async ({ page }) => {
      const box = seen(page.getByPlaceholder(/message brand/i));
      if (!await appears(box)) return ctx.blocked('No message box in Gallery view.');
      const faint = async () => (await page.evaluate(unreadableText, ['body', 3])).filter((words) => /message brand/i.test(words)).length;
      ctx.check('The hint can be read', await faint() === 0);
      // Typed into the box only and taken out again. Nothing is sent.
      await box.fill('Hello');
      const typed = (await page.evaluate(unreadableText, ['body', 3])).filter((words) => /^typed in message brand/i.test(words)).length;
      await box.fill('');
      ctx.check('The words you type can be read', typed === 0);
    }, DESKTOP);
  }),
  replay('V1-2', 'guest', 'Runway marks what is chosen without a coloured outline', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const chosen = await page.evaluate(litEdges, '.desktop-runway-media-strip-items [aria-current=true], .desktop-runway-rail-card[aria-current=true]');
      if (chosen.looked) ctx.check('Chosen photo and design', chosen.lit.length === 0, chosen.lit.slice(0, 3));
      const help = seen(page.getByRole('button', { name: 'Runway help' }));
      const spot = page.locator('.desktop-runway-guide-spotlight');
      if (!await spot.isVisible().catch(() => false)) await help.click({ timeout: 4000 }).catch(() => {});
      if (await appears(spot, 4000)) { const { lit } = await page.evaluate(litEdges, '.desktop-runway-guide-spotlight'); ctx.check('The guide\'s spotlight', lit.length === 0, lit); }
      else if (!chosen.looked) ctx.blocked('No chosen photo and no spotlight were shown.');
    }, DESKTOP);
  }),
  replay('V1-4', 'guest', 'A long price range stays on one row on Runway at 800 pixels', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const next = seen(page.getByRole('button', { name: 'Next design' }));
      let ranges = 0; const broken = [];
      for (let step = 0; step < 6; step += 1) {
        const rows = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((item) => item.offsetParent && /^₦[\d,.]+\s*[–-]\s*₦[\d,.]+$/.test(item.innerText?.trim() ?? '') && ![...item.children].some((child) => /₦.*₦/s.test(child.innerText ?? ''))).map((item) => { const range = document.createRange(); range.selectNodeContents(item); return { text: item.innerText.trim().replace(/\s+/g, ' '), rows: new Set([...range.getClientRects()].filter((box) => box.width > 1).map((box) => Math.round(box.top / 6))).size }; }));
        ranges += rows.length; broken.push(...rows.filter((row) => row.rows > 1).map((row) => row.text));
        if (await next.getAttribute('aria-disabled', { timeout: 2000 }).catch(() => 'true') === 'true') break;
        await next.click(); await page.waitForTimeout(1200);
      }
      if (!ranges) return ctx.blocked('None of the first designs has a price range.');
      ctx.check(`${ranges} price ranges, each on one row`, broken.length === 0, [...new Set(broken)]);
    }, TABLET);
  }),
  replay('V1-5', 'guest', 'The sound button on phone Runway covers no other button', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      let looked = 0; const covered = new Set();
      for (let step = 0; step < 8; step += 1) {
        const hits = await page.evaluate(() => {
          const inView = (item) => { const box = item.getBoundingClientRect(); return box.width > 4 && box.height > 4 && box.top >= 0 && box.bottom <= innerHeight; };
          const buttons = [...document.querySelectorAll('button')].filter((item) => inView(item));
          const sound = buttons.filter((item) => /\b(un)?mute\b|sound/i.test(item.getAttribute('aria-label') ?? ''));
          return sound.map((item) => { const a = item.getBoundingClientRect(); return buttons.filter((other) => { if (other === item || other.contains(item) || item.contains(other)) return false; const b = other.getBoundingClientRect(); return b.width < 120 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6; }).map((other) => other.getAttribute('aria-label') ?? 'a button'); });
        });
        looked += hits.length; hits.flat().forEach((name) => covered.add(name));
        await page.mouse.move(250, 450); await page.mouse.wheel(0, 900); await page.waitForTimeout(1200);
      }
      if (!looked) return ctx.blocked('None of the first designs has sound.');
      ctx.check('It has its own place', covered.size === 0, [...covered]);
    }, PHONE_WIDE);
  }),
  replay('V1-8', 'guest', '"Scroll to explore" covers no button on Runway at 800 pixels', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit('/runway', async ({ page }) => {
      const cue = seen(page.locator('.desktop-runway-scroll-cue'));
      if (!await appears(cue, 6000)) return ctx.blocked('The hint was not shown.');
      const under = await cue.evaluate((item) => { const a = item.getBoundingClientRect(); return [...document.querySelectorAll('button')].filter((other) => { const b = other.getBoundingClientRect(); return b.width > 4 && b.width < 200 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3; }).map((other) => other.getAttribute('aria-label') ?? other.innerText.trim()); });
      ctx.check('Nothing is under it', under.length === 0, under.slice(0, 4));
    }, TABLET);
  }),
  replay('V1-10', 'guest', 'The banner on a brand\'s Us tab fills its box', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(STORE.replace('Store', 'Us'), async ({ page }) => {
      const found = await page.evaluate(() => {
        const box = [...document.querySelectorAll('main section')].find((item) => item.querySelector('img') && item.querySelector('h1, h2') && item.getBoundingClientRect().width > 500);
        const picture = box?.querySelector('img');
        return picture && { box: Math.round(box.clientWidth), picture: Math.round(picture.getBoundingClientRect().width) };
      });
      if (!found) return ctx.blocked('The Us tab shows no banner.');
      ctx.check('The picture is as wide as its box', found.picture >= found.box - 4, `${found.picture} of ${found.box}px`);
    }, DESKTOP);
  }),
  replay('V1-12', 'guest', 'A chosen colour and photo on a product have no coloured edge', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(SIZED_PIECE, async ({ page }) => {
      const { looked, lit } = await page.evaluate(litEdges, 'main button[aria-pressed=true]');
      if (!looked) return ctx.blocked('Nothing is chosen on this product.');
      ctx.check(`${looked} chosen`, lit.length === 0, lit.slice(0, 4));
    }, DESKTOP);
  }),
  replay('V1-13', 'guest', 'The big product photo has soft corners', async (ctx) => {
    const { visit } = await ctx.session('guest');
    await visit(SIZED_PIECE, async ({ page }) => {
      const corner = await page.evaluate(() => {
        const big = [...document.querySelectorAll('main img')].filter((item) => item.offsetParent && item.clientWidth > 250).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
        if (!big) return null;
        const size = big.getBoundingClientRect(); let round = parseFloat(getComputedStyle(big).borderTopLeftRadius) || 0;
        // A frame that cuts the picture rounds it only when it hugs the picture.
        for (let node = big.parentElement; node && node.tagName !== 'MAIN'; node = node.parentElement) { const style = getComputedStyle(node); const box = node.getBoundingClientRect(); if (style.overflowX !== 'visible' && Math.abs(box.left - size.left) < 3 && Math.abs(box.top - size.top) < 3) round = Math.max(round, parseFloat(style.borderTopLeftRadius) || 0); }
        return round;
      });
      if (corner === null) return ctx.blocked('No big photo was shown.');
      ctx.check('Its corners are round', corner >= 4, `${corner}px`);
    }, DESKTOP);
  }),
];
