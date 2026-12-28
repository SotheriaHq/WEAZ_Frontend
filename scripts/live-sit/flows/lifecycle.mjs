// Flows that write. They only ever touch records they made in this run or a
// former one, on a brand named in the local list, and they tidy up after.
import { rowsOf, unwrap } from '../checks.mjs';
import { NAME_PREFIX } from '../ledger.mjs';
import { brandIdOf } from './brand.mjs';

const PRIVATE_STATES = new Set([401, 403, 404, 410]);
const LOCK = 'brand-catalogue';

/** Product, design and collection share one life: draft, edit, archive, restore, remove. */
const KINDS = {
  product: {
    base: '/products', guestPage: (id) => `/products/${id}`, ownerPage: (id) => `/studio/store/products/${id}/edit`,
    create: { path: '/products', body: (name) => ({ name, description: 'Automatic check. Safe to delete.', currency: 'NGN', price: 1000, isActive: false }) },
    idOf: (body) => body?.id ?? body?.product?.id,
    list: (brand) => `/brands/${brand}/products?limit=50&publicationStatus=DRAFT`,
    nameKey: 'name', edit: (name) => ({ name, price: 1250 }), edited: (row) => Number(row.price) === 1250,
    archive: ['POST', 'archive'], restore: ['POST', 'unarchive'],
    isArchived: (row) => Boolean(row.archivedAt),
    isPrivateDraft: (row) => row.isActive === false && (row.publicationStatus ?? 'DRAFT') === 'DRAFT' && !row.archivedAt,
  },
  design: {
    base: '/designs', guestPage: (id) => `/designs/${id}`, ownerPage: (id) => `/designs/${id}/edit`,
    create: { path: '/designs/initialize', body: (title) => ({ title, description: 'Automatic check. Safe to delete.', visibility: 'PRIVATE', type: 'EVERYBODY', files: [], draftOnly: true }) },
    idOf: (body) => body?.designId ?? body?.id ?? body?.collectionId,
    list: () => '/designs/my/drafts?limit=50',
    nameKey: 'title', edit: (title) => ({ title }), edited: () => true,
    archive: ['PATCH', 'archive'], restore: ['PATCH', 'unarchive'],
    isArchived: (row) => row.status === 'ARCHIVED',
    isPrivateDraft: (row) => row.status === 'DRAFT' && row.visibility === 'PRIVATE',
  },
  collection: {
    base: '/store-collections', guestPage: (id) => `/collections/${id}`, ownerPage: (id) => `/collections/${id}/edit`,
    create: { path: '/store-collections/initialize', body: (title) => ({ title, description: 'Automatic check. Safe to delete.', mode: 'existing' }) },
    idOf: (body) => body?.sessionId ?? body?.id ?? body?.collectionId,
    list: (_brand, owner) => `/store-collections/user/${owner}?limit=50&visibility=all`,
    nameKey: 'title', edit: (title) => ({ title }), edited: () => true,
    archive: ['PATCH', 'archive'], restore: ['PATCH', 'unarchive'],
    isArchived: (row) => row.status === 'ARCHIVED',
    isPrivateDraft: (row) => row.status === 'DRAFT' && row.visibility === 'PRIVATE',
  },
};

async function rowNamed(ctx, kind, name) {
  const { get, state } = await ctx.session('brand');
  const answer = await get(KINDS[kind].list(brandIdOf(state.profile), state.profile.id));
  return rowsOf(answer.body).find((row) => row[KINDS[kind].nameKey] === name) ?? null;
}

/** Finds out what became of creates that never got an answer, without sending them again. */
async function settleOldCreates(ctx, kind) {
  for (const entry of ctx.ledger.unsettledCreates().filter((item) => item.create.kind === kind)) {
    const row = await rowNamed(ctx, kind, entry.create.name);
    if (row) ctx.ledger.adopt(row.id, kind, entry.create.name);
    ctx.ledger.finish(entry.n, row ? 'applied' : 'not-applied');
  }
}

const isGone = (status, row) => PRIVATE_STATES.has(status) || Boolean(row?.deletedAt);

async function remove(ctx, kind, id) {
  const { get } = await ctx.session('brand');
  const path = `${KINDS[kind].base}/${id}`;
  const before = await get(path);
  // The record has just been read, so an older unanswered write to it is settled.
  ctx.ledger.settle(id, 'read-later');
  if (!isGone(before.status, unwrap(before.body))) await ctx.write({ method: 'DELETE', path, id, applied: isGone });
  const after = await get(path);
  const gone = isGone(after.status, unwrap(after.body));
  if (gone) ctx.ledger.markRemoved(id);
  return gone;
}

function lifecycle(kind) {
  const spec = KINDS[kind];
  return {
    id: `brand-${kind}-lifecycle`, role: 'brand', writes: true, lock: LOCK, lines: { 'CAT-01': 'part' },
    title: `A private test ${kind}: draft, edit, archive, restore, remove`,
    async run(ctx) {
      const { get, visit } = await ctx.session('brand');
      const guest = await ctx.session('guest');
      await settleOldCreates(ctx, kind);
      for (const old of ctx.ledger.openRecords().filter((record) => record.kind === kind)) await remove(ctx, kind, old.id);

      const name = `${NAME_PREFIX} ${kind} ${ctx.runId}`;
      const made = await ctx.write({ method: 'POST', path: spec.create.path, body: spec.create.body(name), create: { kind, name } });
      if (made.outcome === 'refused') return ctx.blocked(`SIT refused to make a draft (${made.status}).`);
      let id = made.outcome === 'applied' ? spec.idOf(unwrap(made.body)) : null;
      if (!id) id = (await rowNamed(ctx, kind, name))?.id ?? null;
      if (!id) return ctx.check('The draft was made', false, `answer ${made.status}, and no draft with that name exists`);
      ctx.ledger.adopt(id, kind, name);

      const read = async () => { const answer = await get(`${spec.base}/${id}`); return { status: answer.status, row: unwrap(answer.body) ?? {} }; };
      const hidden = async (stage) => {
        const answer = await guest.get(`${spec.base}/${id}`, { anonymous: true, expectDenied: true });
        ctx.check(`${stage}: a guest cannot read it`, PRIVATE_STATES.has(answer.status), `answered ${answer.status}`);
      };
      try {
        ctx.check('It starts as a private draft', spec.isPrivateDraft((await read()).row));
        await hidden('Draft');
        await guest.visit(spec.guestPage(id), async (view) => ctx.check('Draft: the guest page does not show its name', !view.text.includes(name)));

        const renamed = `${name} edited`;
        await ctx.write({ method: 'PATCH', path: `${spec.base}/${id}`, body: spec.edit(renamed), id, applied: (_status, row) => row[spec.nameKey] === renamed });
        const edited = (await read()).row;
        ctx.check('An edit is saved and read back', edited[spec.nameKey] === renamed && spec.edited(edited));
        await visit(spec.ownerPage(id), async (view) => {
          const shown = await view.page.evaluate((wanted) => document.body.innerText.includes(wanted) || [...document.querySelectorAll('input, textarea')].some((field) => field.value === wanted), renamed);
          ctx.check('The Studio editor shows the saved name', !view.crashed && shown, view.crashed ?? view.path);
        });

        await ctx.write({ method: spec.archive[0], path: `${spec.base}/${id}/${spec.archive[1]}`, id, applied: (_status, row) => spec.isArchived(row) });
        ctx.check('Archive takes effect', spec.isArchived((await read()).row));
        await hidden('Archived');
        await ctx.write({ method: spec.restore[0], path: `${spec.base}/${id}/${spec.restore[1]}`, id, applied: (_status, row) => !spec.isArchived(row) });
        ctx.check('Restore brings it back as a private draft', spec.isPrivateDraft((await read()).row));
        await hidden('Restored');
      } finally {
        ctx.check('Remove takes effect', await remove(ctx, kind, id));
      }
      await hidden('Removed');
    },
  };
}

export default ['product', 'design', 'collection'].map(lifecycle);
