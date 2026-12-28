import { API_ORIGIN, SITE_ORIGIN } from '../guard.mjs';
import { PRIVATE_KEYS, emailsIn, filledKeys, locationMismatch, nairaCodes, pathsWithEmail, robotsConflict, rowsOf, unwrap, walk } from '../checks.mjs';
import { pastRightEdge } from '../session.mjs';

const WIDTHS = [[360, 780], [760, 1024], [1280, 900]];

/** Every brand and owner mentioned anywhere in some API answers. */
function namedIn(answers) {
  const brands = new Map(); const brandIds = new Set(); const owners = new Set();
  walk(answers, (key, value) => {
    if (key === 'brandId' && typeof value === 'string') brandIds.add(value);
    if (key === 'ownerId' && typeof value === 'string') owners.add(value);
    if (key === 'owner' && typeof value?.id === 'string') owners.add(value.id);
    if (key === 'brand' && typeof value?.id === 'string') { brandIds.add(value.id); if (value.name) brands.set(value.id, { ...brands.get(value.id), ...value }); }
  });
  return { brands: [...brands.values()], brandIds: [...brandIds], owners: [...owners] };
}

/** Public records to look at. Read once per run and shared by the guest flows. */
export async function publicSample(ctx) {
  return ctx.once('public-sample', async () => {
    const { get } = await ctx.session('guest');
    const designs = rowsOf((await get('/collections/market?limit=12')).body);
    const collections = rowsOf((await get('/store-collections?limit=12')).body);
    const catalog = rowsOf((await get('/market/catalog?limit=12')).body);
    const search = unwrap((await get('/v1/search?q=a&limit=20')).body);
    const first = namedIn([catalog, designs, collections, search]);
    const owners = first.owners.slice(0, 6);
    const profiles = [];
    for (const id of owners) profiles.push(unwrap((await get(`/collections/user/${id}?limit=5`)).body));
    const { brands, brandIds: allBrandIds } = namedIn([catalog, designs, collections, search, profiles]);
    const brandIds = allBrandIds.slice(0, 6);
    const products = [];
    for (const id of brandIds) products.push(...rowsOf((await get(`/brands/${id}/products?limit=6`)).body));
    return { designs, collections, catalog, search, profiles, brands, owners, brandIds, products };
  });
}

const PROTECTED_READS = [
  '/auth/profile', '/store/orders', '/custom-orders', '/notifications', '/messaging/inbox', '/users/me/profile',
  '/users/me/delivery-addresses', '/payment/attempts', '/payment/saved-cards', '/store/wallet', '/uploads/my-files',
  '/admin/users', '/admin/orders', '/admin/custom-orders', '/admin/dispute-queue', '/admin/finance/overview', '/admin/audit-logs',
];
const PRIVATE_PAGES = ['/orders', '/messages', '/notifications', '/settings', '/bag', '/bag/payment-history', '/account/reviews', '/studio', '/admin', '/admin/finance'];

export default [
  {
    id: 'guest-public-data', role: 'guest', lines: { 'PRIV-01': 'part' },
    title: 'Public answers carry no private details',
    async run(ctx) {
      const { get } = await ctx.session('guest');
      const sample = await publicSample(ctx);
      if (!sample.designs.length && !sample.products.length) return ctx.blocked('No public designs or products to look at.');
      const answers = [['designs', sample.designs], ['collections', sample.collections], ['catalogue', sample.catalog], ['products', sample.products], ['search', sample.search], ['brand pages', sample.profiles]];
      for (const row of sample.designs.slice(0, 3)) answers.push(['design', (await get(`/designs/${row.id}`)).body]);
      for (const row of sample.products.slice(0, 3)) answers.push(['product', (await get(`/products/${row.id}`)).body]);
      for (const id of sample.owners.slice(0, 3)) answers.push(['public profile', (await get(`/users/${id}/profile/public`)).body]);
      const keys = answers.flatMap(([name, body]) => filledKeys(body, PRIVATE_KEYS).map((path) => `${name}: ${path}`));
      const mails = answers.flatMap(([name, body]) => pathsWithEmail(body).map((path) => `${name}: ${path}`));
      ctx.check('No password, ID, bank, phone or email field is filled', keys.length === 0, keys.slice(0, 5));
      ctx.check('No email address appears in any text', mails.length === 0, mails.slice(0, 5));
    },
  },
  {
    id: 'guest-api-refused', role: 'guest', lines: { 'PRIV-01': 'part', 'AUTH-01': 'part', 'AUTH-02': 'part' },
    title: 'Signed-out requests for private data are refused',
    async run(ctx) {
      const { get } = await ctx.session('guest');
      for (const path of PROTECTED_READS) {
        const { status } = await get(path, { anonymous: true, expectDenied: true });
        ctx.check(`GET ${path} is refused`, status === 401 || status === 403, `answered ${status}`);
      }
    },
  },
  {
    id: 'guest-pages-refused', role: 'guest', lines: { 'PRIV-01': 'part', 'AUTH-01': 'part' },
    title: 'Signed-out visits to private pages go to sign-in',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      await ctx.each(PRIVATE_PAGES, (path) => visit(path, async (view) => {
        ctx.check(`${path} goes to sign-in`, view.path.startsWith('/login') && !view.crashed, `ended on ${view.path}`);
      }));
    },
  },
  {
    id: 'guest-indexing', role: 'guest', lines: { 'OPS-01': 'part' },
    title: 'SIT stays out of search engines',
    async run(ctx) {
      const { anchor } = await ctx.session('guest');
      const fetchSite = (path) => anchor.evaluate(async (url) => {
        const response = await fetch(url, { cache: 'no-store' });
        return { status: response.status, robots: response.headers.get('x-robots-tag'), text: (await response.text()).slice(0, 20_000) };
      }, `${SITE_ORIGIN}${path}`);
      for (const path of ['/', '/market', '/login', '/admin', '/settings']) {
        const answer = await fetchSite(path);
        ctx.check(`${path} says noindex`, /noindex/i.test(answer.robots ?? ''), `X-Robots-Tag: ${answer.robots ?? 'missing'}`);
      }
      const robots = await fetchSite('/robots.txt');
      ctx.check('robots.txt gives one clear answer', robots.status === 200 && !robotsConflict(robots.text), 'the same group both allows and forbids the whole site');
    },
  },
  {
    id: 'guest-email-links', role: 'guest', lines: { 'AUTH-09': 'part' },
    title: 'Emailed links do nothing until a person confirms',
    async run(ctx) {
      const { visit, state } = await ctx.session('guest');
      for (const path of ['/change-email/confirm', '/reset-password']) {
        const before = state.blocked.length;
        await visit(`${path}?token=live-check-not-a-real-link`, async (view) => {
          await view.page.waitForTimeout(3000);
          const sent = state.blocked.slice(before).filter((item) => item.path.startsWith('/auth/'));
          ctx.check(`${path} sends nothing on load`, sent.length === 0, sent.map((item) => item.path));
          ctx.check(`${path} removes the token from the address`, !view.page.url().includes('live-check-not-a-real-link'));
        });
      }
    },
  },
  {
    id: 'guest-shop-journey', role: 'guest', lines: { 'SHOP-01': 'part' },
    title: 'Market, search and a product page work signed out',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      const { products } = await publicSample(ctx);
      const product = products.find((row) => row.slug && row.name);
      if (!product) return ctx.blocked('No public product with a page to open.');
      const name = product.name.trim();
      await visit('/market', async (view) => {
        ctx.check('Market opens with items', !view.crashed && /₦\s?\d/.test(view.text), view.crashed ?? 'no price on the page');
      });
      await visit(`/search?q=${encodeURIComponent(name)}`, async (view) => {
        ctx.check('Search finds the product by name', view.text.toLowerCase().includes(name.toLowerCase()));
      });
      await visit(`/p/${encodeURIComponent(product.slug)}`, async (view) => {
        const shows = (text) => text.toLowerCase().includes(name.toLowerCase()) && /₦\s?\d/.test(text);
        ctx.check('Product page shows its name and price', shows(view.text), view.location);
        const pictures = await view.page.evaluate(() => [...document.images].filter((image) => image.complete && image.naturalWidth > 50).length);
        ctx.check('Product page shows a photo', pictures > 0);
        await view.page.reload({ waitUntil: 'domcontentloaded' });
        await view.page.waitForFunction((wanted) => document.body.innerText.toLowerCase().includes(wanted), name.toLowerCase(), { timeout: 20_000 }).catch(() => {});
        ctx.check('It is still there after a reload', shows(await view.page.evaluate(() => document.body.innerText)));
      });
    },
  },
  {
    id: 'guest-drafts-hidden', role: 'guest', lines: { 'CAT-01': 'part', 'PRIV-01': 'part' },
    title: 'Public lists show published items only',
    async run(ctx) {
      const sample = await publicSample(ctx);
      const rows = [...sample.designs, ...sample.collections, ...sample.products, ...sample.catalog];
      if (!rows.length) return ctx.blocked('No public items to look at.');
      const hidden = rows.filter((row) => (row.status && row.status !== 'PUBLISHED') || (row.publicationStatus && row.publicationStatus !== 'PUBLISHED') || row.visibility === 'PRIVATE' || row.archivedAt || row.deletedAt);
      ctx.check('No draft, private, archived or deleted item is listed', hidden.length === 0, hidden.slice(0, 5).map((row) => row.id));
    },
  },
  {
    id: 'guest-brand-location', role: 'guest', lines: { 'CAT-03': 'full', 'UI-09': 'part' },
    title: 'Brand places and countries agree, and brand pages have their own title',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      const { brands, owners } = await publicSample(ctx);
      const placed = brands.filter((brand) => brand.country && (brand.state || brand.city));
      if (!placed.length) return ctx.blocked('No public brand shows both a country and a state.');
      for (const brand of placed) ctx.check(`${brand.name}: country matches its state`, !locationMismatch(brand), [brand.city, brand.state, brand.country].filter(Boolean).join(', '), ['CAT-03']);
      await ctx.each(owners.slice(0, 4), (id) => visit(`/profile/${id}`, async (view) => {
        const line = view.text.split('\n').find((text) => locationMismatch({ location: text }));
        ctx.check(`brand page ${id.slice(0, 8)}: place on the page agrees`, !view.crashed && !line, view.crashed ?? line, ['CAT-03']);
        ctx.check(`brand page ${id.slice(0, 8)}: has its own title`, view.title !== 'ARU' && view.title.length > 5, view.title, ['UI-09']);
      }));
    },
  },
  {
    id: 'guest-layout', role: 'guest', lines: { 'UI-02': 'part', 'UI-09': 'part' },
    title: 'Public pages fit three widths and have their own title',
    async run(ctx) {
      const { visit } = await ctx.session('guest');
      const { products } = await publicSample(ctx);
      const slug = products.find((row) => row.slug)?.slug;
      const pages = [['/market', /^Market \|/], ['/size-charts', /^Size Charts \|/], ...(slug ? [[`/p/${slug}`, /.+/]] : [])];
      await ctx.each(pages.flatMap(([path, title]) => WIDTHS.map(([width, height]) => ({ path, title, width, height }))), ({ path, title, width, height }) => visit(path, async (view) => {
        const wide = await view.page.evaluate(pastRightEdge);
        ctx.check(`${path} fits ${width}px`, !view.crashed && wide.length === 0, view.crashed ?? wide);
        if (width !== 1280) return;
        ctx.check(`${path} has its own title`, title.test(view.title) && view.title !== 'ARU', view.title);
        ctx.check(`${path} shows ₦, not NGN`, nairaCodes(view.text).length === 0, nairaCodes(view.text).slice(0, 3));
        ctx.check(`${path} shows no email address`, emailsIn(view.text).length === 0);
      }, { width, height }));
    },
  },
  {
    id: 'guest-service-health', role: 'guest', lines: { 'OPS-01': 'part' },
    title: 'The SIT service answers and is ready',
    async run(ctx) {
      const { get } = await ctx.session('guest');
      const ready = await get('/ready');
      ctx.check(`${API_ORIGIN.slice(8)} is ready`, ready.status === 200, `answered ${ready.status}`);
      const legal = rowsOf((await get('/legal/versions')).body);
      ctx.check('Legal document versions are published', legal.length > 0);
    },
  },
];
