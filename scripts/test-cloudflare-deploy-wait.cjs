const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname, 'purge-cloudflare-cache.cjs'), 'utf8');
const sha = 'a'.repeat(40);
const deployment = (name, status, extra = {}) => ({ id: 'fixture-release', environment: 'production',
  deployment_trigger: { metadata: { commit_hash: sha, branch: 'SIT', commit_dirty: false } }, project_name: 'fixture-project', latest_stage: { name, status }, ...extra });
function fixture(stages, env = {}) {
  let clock = 0, polls = 0;
  const events = [];
  const pagesRequested = [];
  const module = { exports: {} };
  vm.runInNewContext(source, { module, require: { main: null }, AbortSignal,
    process: { env: { CF_API_TOKEN: 'fixture-not-a-credential', CF_ZONE_ID: 'fixture-zone',
      CF_ACCOUNT_ID: 'fixture-account', CF_PAGES_PROJECT_NAME: 'fixture-project',
      CF_WAIT_COMMIT_SHA: sha, CF_WAIT_BRANCH: 'SIT', CF_WAIT_POLL_SEC: '1', CF_WAIT_TIMEOUT_SEC: '10', ...env },
      exit(code) { throw new Error('exit:' + code); } },
    console: { log() {}, warn() {}, error() {} }, Date: { now: () => clock },
    setTimeout(callback, delay) { clock += delay; callback(); },
    fetch: async (url, init) => {
      assert(init.signal, 'Every provider call has a bounded timeout.');
      if (url.endsWith('/user/tokens/verify')) return { ok: true, json: async () => ({ result: { status: 'active' } }) };
      if (url.includes('/deployments?')) {
        assert.match(url, /\/accounts\/fixture-account\/pages\/projects\/fixture-project\/deployments\?env=production&per_page=25&page=/);
        const page = Number(url.match(/[?&]page=(\d+)/)[1]);
        pagesRequested.push(page);
        if (page === 1) polls += 1;
        const current = stages[Math.min(polls - 1, stages.length - 1)];
        if (current.error) return { ok: false, status: 500, json: async () => ({ success: false, errors: [{code: 1234, message: 'private fixture text'}], env_vars: { SECRET:'private fixture text'} }) };
        if (current.pages) {
          events.push('page:' + page);
          return { ok: true, json: async () => ({ result: current.pages[page - 1] || [], result_info: { total_pages: current.pages.length } }) };
        }
        events.push('poll:' + current.latest_stage.name + ':' + current.latest_stage.status);
        return { ok: true, json: async () => ({ result: [current] }) };
      }
      assert(url.endsWith('/purge_cache')); assert.equal(init.method, 'POST');
      events.push('purge'); return { ok: true, json: async () => ({ result: { id: 'fixture-purge' } }) };
    },
  }, { filename: 'purge-cloudflare-cache.cjs' });
  return { main: module.exports.main, events, pagesRequested, polls: () => polls };
}
test('actual purge flow waits past clone/build success and active deploy until production deploy succeeds', async () => {
  const f = fixture([deployment('clone_repo', 'active'), deployment('clone_repo', 'success'),
    deployment('build', 'active'), deployment('build', 'success'), deployment('deploy', 'active'), deployment('deploy', 'success')]);
  await f.main(); assert.equal(f.polls(), 6); assert.equal(f.events.at(-1), 'purge');
  assert.equal(f.events.filter(e => e === 'purge').length, 1);
});
for (const status of ['failure', 'canceled', 'cancelled', 'skipped']) test(status + ' release never purges', async () => {
  const f = fixture([deployment('deploy', status)]);
  await assert.rejects(f.main(), /exit:1/); assert(!f.events.includes('purge'));
});
for (const [label, value] of [
  ['preview', deployment('deploy', 'success', { environment: 'preview' })],
  ['unknown environment', deployment('deploy', 'success', { environment: undefined })],
  ['wrong commit', deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: 'b'.repeat(40), branch: 'SIT' } } })],
  ['abbreviated provider SHA', deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: sha.slice(0,8), branch: 'SIT' } } })],
  ['wrong branch', deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: sha, branch: 'main' } } })],
  ['unknown branch', deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: sha } } })],
  ['wrong configured production branch', deployment('deploy', 'success', { source: { config: { production_branch: 'main' } } })],
  ['wrong project', deployment('deploy', 'success', { project_name: 'different-project' })],
  ['dirty commit', deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: sha, branch: 'SIT', commit_dirty: true } } })],
  ['active deploy', deployment('deploy', 'active')],
  ['successful build only', deployment('build', 'success')],
  ['unknown stage', deployment('unknown', 'success')],
]) test(label + ' cannot establish a successful production release', async () => {
  const f = fixture([value]); await assert.rejects(f.main(), /exit:1/); assert(!f.events.includes('purge'));
});
test('skipped deployment cannot pass even if stage status incorrectly says success', async () => {
  const f = fixture([deployment('deploy', 'success', { is_skipped: true })]);
  await assert.rejects(f.main(), /exit:1/); assert(!f.events.includes('purge'));
});
test('explicit release wait fails closed without project configuration', async () => {
  const f = fixture([deployment('deploy', 'success')], { CF_PAGES_PROJECT_NAME: '' });
  await assert.rejects(f.main(), /exit:1/); assert.equal(f.polls(), 0); assert(!f.events.includes('purge'));
});

test('production-only request paginates past a full first page and finds exact SHA on page two', async () => {
  const other = deployment('deploy', 'success', { deployment_trigger: { metadata: { commit_hash: 'b'.repeat(40), branch: 'SIT' } } });
  const f = fixture([{ pages: [Array.from({ length: 25 }, () => other), [deployment('deploy', 'success')]] }]);
  await f.main();
  assert.deepEqual(f.pagesRequested, [1, 2]);
  assert.deepEqual(f.events, ['page:1', 'page:2', 'purge']);
});
test('bounded scan never purges an unavailable SHA, even with many production pages', async () => {
  const other = deployment('deploy','success',{deployment_trigger:{metadata:{commit_hash:'b'.repeat(40),branch:'SIT'}}});
  const f = fixture([{ pages: Array.from({length:12},()=>Array.from({length:25},()=>other)) }], {CF_WAIT_TIMEOUT_SEC:'2'});
  await assert.rejects(f.main(), /exit:1/);
  assert.equal(f.polls(),2);
  assert.equal(Math.max(...f.pagesRequested),8);
  assert.equal(f.pagesRequested.length,16);
  assert(!f.events.includes('purge'));
});
for (const missing of [{CF_WAIT_COMMIT_SHA:sha.slice(0,8)}, {CF_WAIT_BRANCH:''}, {CF_WAIT_BRANCH:'feature-preview'}, {CF_WAIT_COMMIT_SHA:'', GITHUB_ACTIONS:'true'}]) test('invalid release identity cannot purge '+JSON.stringify(missing), async()=>{
  const f=fixture([deployment('deploy','success')],missing);
  await assert.rejects(f.main(), /exit:1/);
  assert.equal(f.polls(),0);
  assert(!f.events.includes('purge'));
});

test('provider errors never dump response payload or secret-like fields and cannot purge', async()=>{
  const f=fixture([{error:true}]);
  await assert.rejects(f.main(), error => error.message.includes('Cloudflare API 500 Pages deployment list') && error.message.includes('1234') && !error.message.includes('private fixture text'));
  assert(!f.events.includes('purge'));
});
