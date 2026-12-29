#!/usr/bin/env node
// Live check runner for the SIT site. See README.md in this folder.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN } from './guard.mjs';
import { createLedger, outcomeOf, UnknownOutcomeError } from './ledger.mjs';
import { unwrap } from './checks.mjs';
import { redact } from './redact.mjs';
import { followSit, replayNewBuild } from './new-build.mjs';
import { BlockedError, ROLES, createPacer, createSessions, pageGapMs } from './session.mjs';
import guestFlows from './flows/guest.mjs';
import shopperFlows from './flows/shopper.mjs';
import brandFlows from './flows/brand.mjs';
import adminFlows from './flows/admin.mjs';
import lifecycleFlows from './flows/lifecycle.mjs';
import replayFlows from './flows/replays.mjs';
import laterReplayFlows from './flows/replays-later.mjs';
import thirdReplayFlows from './flows/replays-third.mjs';
import fourthReplayFlows from './flows/replays-fourth.mjs';
import fifthReplayFlows from './flows/replays-fifth.mjs';
import cycleFlows from './flows/cycles.mjs';
import gapFlows from './flows/gaps.mjs';
import demoFlows from './flows/demos.mjs';
import { takeTurn } from './turn.mjs';

export const FLOWS = [...guestFlows, ...shopperFlows, ...brandFlows, ...adminFlows, ...cycleFlows, ...gapFlows, ...demoFlows, ...replayFlows, ...laterReplayFlows, ...thirdReplayFlows, ...fourthReplayFlows, ...fifthReplayFlows, ...lifecycleFlows];
const HOME = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '.tmp', 'live-sit');

const USAGE = `
node scripts/live-sit/run.mjs                      run every read-only flow you are signed in for
node scripts/live-sit/run.mjs signin shopper       sign in once, by hand (shopper, brand or admin)
node scripts/live-sit/run.mjs --role=guest         one role only (repeat with commas)
node scripts/live-sit/run.mjs --line=PRIV-04       flows for one checklist line
node scripts/live-sit/run.mjs --flow=guest-layout  one flow
node scripts/live-sit/run.mjs --bugs               replay every bug the live demos found
node scripts/live-sit/run.mjs --line=D2-01         replay one bug
node scripts/live-sit/run.mjs --flow=new-build     replay the bugs if a new web build is live, else stop at once
node scripts/live-sit/run.mjs --writes             also make, edit and remove private test records
node scripts/live-sit/run.mjs allow-brand NAME     name a test brand that --writes may use
node scripts/live-sit/run.mjs list                 show flows and lines
node scripts/live-sit/run.mjs signout brand        forget a saved sign-in on this computer
Add --show to watch the browser.`;

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);

/** Lines that are fully proven once every one of these flows has passed. */
const FULL_TOGETHER = {
  'UI-08': ['shopper-profile-layout', 'shopper-order-privacy'],
  'UI-09': ['guest-layout', 'guest-brand-location', 'shopper-titles', 'brand-studio-layout', 'admin-pages'],
  'LC-04': ['replay-lc-04-shopper', 'replay-lc-04-brand', 'replay-lc-04-admin'],
  'PRIV-04': ['brand-contact-mask', 'admin-full-contact'],
  'PRIV-05': ['shopper-order-privacy', 'brand-order-staff-ids', 'shopper-staff-steps', 'brand-staff-steps'],
  'ORDER-06': ['brand-order-display', 'brand-late-order-words'],
};

/** One line result: every check passed, one failed, or it could not be judged. */
export function lineResults(flowResults) {
  const lines = {};
  for (const flow of flowResults) {
    for (const [line, reach] of Object.entries(flow.lines)) {
      const entry = (lines[line] ??= { line, result: 'BLOCKED', reach: 'part', passed: 0, failed: 0, flows: [], why: [] });
      entry.flows.push(flow.id);
      const checks = flow.checks.filter((check) => !check.lines || check.lines.includes(line));
      entry.passed += checks.filter((check) => check.ok).length;
      entry.failed += checks.filter((check) => !check.ok).length;
      if (reach === 'full') entry.reach = 'full';
      if (flow.state !== 'DONE') entry.why.push(`${flow.id}: ${flow.reason}`);
      for (const check of checks) if (!check.ok) entry.why.push(`${check.name}${check.detail ? ` (${check.detail})` : ''}`);
    }
  }
  for (const entry of Object.values(lines)) {
    const incomplete = flowResults.some((flow) => entry.flows.includes(flow.id) && flow.state !== 'DONE');
    entry.result = entry.failed ? 'FAIL' : entry.passed && !incomplete ? 'PASS' : 'BLOCKED';
    if (FULL_TOGETHER[entry.line]?.every((id) => entry.flows.includes(id))) entry.reach = 'full';
    if (entry.result === 'PASS' && entry.reach === 'part') entry.result = 'PASS (part)';
  }
  return Object.values(lines).sort((a, b) => a.line.localeCompare(b.line));
}

async function liveBuild(sessions, flows) {
  // Any page of the site can tell. Use one the run opens anyway.
  const roles = new Set(flows.map((flow) => flow.role)); let anchor = null;
  if (!roles.has('guest')) for (const role of roles) anchor ??= (await sessions.get(role).catch(() => null))?.anchor;
  anchor ??= (await sessions.get('guest')).anchor;
  return anchor.evaluate(async (url) => { try { return (await (await fetch(url, { cache: 'no-store' })).json()).buildId ?? null; } catch { return null; } }, `${SITE_ORIGIN}/version.json`);
}

export async function runFlows({ flows, sessions, home, writes = false, say = console.log }) {
  mkdirSync(join(home, 'results'), { recursive: true });
  const started = new Date();
  const runId = started.toISOString().replace(/[-:]/g, '').slice(0, 15);
  const journal = join(home, 'results', `${runId}.jsonl`);
  const ledger = createLedger(join(home, 'ledger.json'));
  const brands = readJson(join(home, 'config.json'), {}).syntheticBrands ?? [];
  const shared = new Map(); const locks = new Map();
  const buildBefore = await liveBuild(sessions, flows);

  async function runFlow(flow) {
    const result = { id: flow.id, title: flow.title, role: flow.role, lines: flow.lines, state: 'DONE', reason: null, checks: [], notes: [], at: new Date().toISOString(), seconds: 0 };
    const begun = Date.now();
    const ctx = {
      runId, ledger,
      session: (role) => sessions.get(role),
      once: (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); },
      each: async (items, use) => { const settled = await Promise.allSettled(items.map(use)); const failed = settled.find((item) => item.status === 'rejected'); if (failed) throw failed.reason; },
      check(name, ok, detail = null, lines = null) {
        const empty = detail === null || detail === undefined || (Array.isArray(detail) && !detail.length);
        result.checks.push({ name: redact(name), ok: Boolean(ok), detail: ok || empty ? null : redact(detail), lines });
      },
      blocked(reason) { result.state = 'BLOCKED'; result.reason = redact(reason); },
      note(text) { result.notes.push(redact(text)); },
      async write({ method, path, body, id = null, create = null, applied = null }) {
        if (!writes || !flow.writes) throw new Error('Refused: this run may not write.');
        const session = await sessions.get('brand');
        if (!brands.includes(session.state.profile.username)) throw new BlockedError('This brand is not on your list of test brands. Run allow-brand first.');
        const n = ledger.begin({ method, path, id, create });
        session.state.permits.grant(method, path);
        const answer = await session.send(method, path, { body });
        session.state.permits.clear();
        const outcome = outcomeOf(answer.status);
        ledger.finish(n, outcome, answer.status);
        if (outcome !== 'unknown' || create) return { ...answer, outcome };
        // No clear answer. Never send it again: read the record and record what happened.
        await new Promise((resolveWait) => setTimeout(resolveWait, 3000));
        const now = await session.get(`/${path.split('/')[1]}/${id}`);
        const happened = applied ? applied(now.status, unwrap(now.body) ?? {}) : null;
        if (happened === null) throw new UnknownOutcomeError(`${method} on ${path.split('/')[1]} got no clear answer (${answer.status}). It was not repeated.`);
        ledger.settle(id, happened ? 'applied' : 'not-applied');
        return { ...answer, outcome: happened ? 'applied' : 'not-applied' };
      },
    };
    try { await flow.run(ctx); } catch (error) {
      result.state = error instanceof BlockedError || error instanceof UnknownOutcomeError ? 'BLOCKED' : 'ERROR';
      result.reason = redact(error?.message ?? String(error)).split('\n')[0];
    }
    if (!result.checks.length && result.state === 'DONE') { result.state = 'BLOCKED'; result.reason = 'Nothing could be checked.'; }
    result.seconds = Math.round((Date.now() - begun) / 100) / 10;
    appendFileSync(journal, `${JSON.stringify(result)}\n`);
    const bad = result.checks.filter((check) => !check.ok).length;
    say(`${bad ? 'FAIL   ' : result.state === 'DONE' ? 'PASS   ' : `${result.state.padEnd(7)}`} ${flow.id}  ${result.checks.length - bad}/${result.checks.length} checks, ${result.seconds}s${result.reason ? `  ${result.reason}` : ''}`);
    return result;
  }

  // Flows that share a lock run one after another; everything else runs side by side.
  // A flow marked `last` upsets its page on purpose, so it waits for all the others.
  const results = await Promise.all(flows.filter((flow) => !flow.last).map((flow) => {
    if (!flow.lock) return runFlow(flow);
    const next = (locks.get(flow.lock) ?? Promise.resolve()).then(() => runFlow(flow));
    locks.set(flow.lock, next);
    return next;
  }));
  for (const flow of flows.filter((item) => item.last)) results.push(await runFlow(flow));

  const buildAfter = await liveBuild(sessions, flows).catch(() => null);
  const lines = lineResults(results);
  const report = {
    runId, started: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000), site: SITE_ORIGIN,
    build: buildBefore, buildChangedDuringRun: buildBefore !== buildAfter, lines, flows: results, leftBehind: ledger.openRecords().map(({ kind, name }) => ({ kind, name })),
  };
  writeFileSync(join(home, 'results', `${runId}.json`), JSON.stringify(report, null, 2));
  const wat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }).format(started);
  const markdown = [`# Live SIT run ${wat} WAT`, '', `Web build ${buildBefore ?? 'unknown'}${report.buildChangedDuringRun ? `, changed to ${buildAfter ?? 'unknown'} during the run: repeat before ticking anything` : ''}. ${results.length} flows, ${report.seconds}s.`, '',
    '"PASS (part)" means the script proved its share. The rest of that line still needs a person.', '', '| Line | Result | Checks | Flows | Why |', '| --- | --- | --- | --- | --- |',
    ...lines.map((entry) => `| ${entry.line} | ${entry.result} | ${entry.passed} of ${entry.passed + entry.failed} | ${entry.flows.join(', ')} | ${entry.why.slice(0, 6).join('; ').replace(/\|/g, '/')} |`),
    ...(report.leftBehind.length ? ['', `Test records still on SIT: ${report.leftBehind.map((item) => item.name).join(', ')}. The next --writes run removes them.`] : []), ''].join('\n');
  writeFileSync(join(home, 'results', `${runId}.md`), markdown);
  writeFileSync(join(home, 'results', 'latest.md'), markdown);
  return report;
}

export function selectFlows(options, flows = FLOWS) {
  const wanted = (name) => options[name]?.split(',').map((item) => item.trim()).filter(Boolean);
  const roles = wanted('role'); const lines = wanted('line')?.map((item) => item.toUpperCase()); const ids = wanted('flow');
  return flows.filter((flow) => (!roles || roles.includes(flow.role)) && (!lines || lines.some((line) => flow.lines[line])) && (!ids || ids.includes(flow.id)) && (!options.bugs || flow.bug) && (!flow.writes || options.writes));
}

async function main(argv) {
  const options = Object.fromEntries(argv.filter((item) => item.startsWith('--')).map((item) => { const [key, ...rest] = item.slice(2).split('='); return [key, rest.length ? rest.join('=') : true]; }));
  const [command = 'run', value] = argv.filter((item) => !item.startsWith('--'));
  if (process.env.CI) throw new Error('Refused: live runs stay on your own computer, never in public build logs.');
  if (options.help || command === 'help') return console.log(USAGE);
  if (command === 'list') return console.log(FLOWS.map((flow) => `${flow.id.padEnd(28)} ${flow.role.padEnd(8)} ${flow.writes ? 'writes ' : 'reads  '} ${Object.keys(flow.lines).join(', ')}`).join('\n'));
  const configFile = join(HOME, 'config.json');
  if (command === 'allow-brand') {
    if (!value) throw new Error('Give the username of the test brand.');
    const config = readJson(configFile, {});
    config.syntheticBrands = [...new Set([...(config.syntheticBrands ?? []), value])];
    mkdirSync(HOME, { recursive: true }); writeFileSync(configFile, JSON.stringify(config, null, 2));
    return console.log(`Test brands that --writes may use: ${config.syntheticBrands.join(', ')}`);
  }
  const rolesHere = Object.keys(ROLES).concat('guest').filter((role) => process.env[`ARU_LIVE_CDP_${role.toUpperCase()}`]);
  if (options.flow === 'new-build') {
    const roles = typeof options.role === 'string' ? options.role.split(',') : rolesHere.length ? rolesHere : ['guest', ...Object.keys(ROLES).filter((role) => existsSync(join(HOME, 'profiles', role)))];
    const turn = takeTurn(HOME, roles);
    if (turn.busy) return console.log(`BLOCKED new-build  another replay is using the ${turn.busy} role. It runs again next time.`);
    const outcome = await replayNewBuild({
      // With a long wait between pages a turn holds fewer replays, so it still ends within a few minutes.
      home: HOME, roles, flows: FLOWS, atATime: pageGapMs() >= 5000 ? 5 : 14, follow: () => followSit(resolve(HOME, '..', '..')),
      run: async (flows) => {
        const sessions = await createSessions({ home: HOME, show: Boolean(options.show), pace: createPacer({ atOnce: Math.min(4, Number(options.pages) || 2) }) });
        try { return await runFlows({ flows, sessions, home: HOME, say: () => {} }); } finally { await sessions.closeAll(); }
      },
    }).finally(turn.release);
    // The runner just updated itself, so the new copy does the replays.
    if (outcome === 'moved') process.exitCode = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...argv], { stdio: 'inherit', windowsHide: true }).status ?? 1;
    return;
  }
  const wanted = command === 'run' ? selectFlows(options) : [];
  const turn = takeTurn(HOME, wanted.filter((flow) => flow.bug).map((flow) => flow.role));
  if (turn.busy) throw new Error(`Another replay is using the ${turn.busy} role on this computer. Wait until it ends.`);
  const sessions = await createSessions({ home: HOME, show: Boolean(options.show), pace: createPacer({ atOnce: Math.min(8, Number(options.pages) || 4) }) });
  if (command === 'signout') { if (!ROLES[value]) throw new Error('Say which: shopper, brand or admin.'); sessions.signOut(value); return console.log(`Forgot the ${value} sign-in on this computer.`); }
  if (command === 'signin') {
    if (!ROLES[value]) throw new Error('Say which: shopper, brand or admin.');
    const done = await sessions.signIn(value);
    console.log(done ? `Signed in as ${value}. You won't need to do this again until SIT ends the session.` : 'The window closed before sign-in finished.');
    process.exitCode = done ? 0 : 1; return;
  }
  if (command !== 'run') throw new Error(`Unknown command "${command}".${USAGE}`);
  const flows = wanted;
  if (!flows.length) throw new Error(`No flow matches.${USAGE}`);
  try {
    const report = await runFlows({ flows, sessions, home: HOME, writes: Boolean(options.writes) });
    const count = (result) => report.lines.filter((entry) => entry.result === result).length;
    console.log(`\nBuild ${report.build ?? 'unknown'}, ${report.seconds}s. Lines: ${count('PASS')} pass, ${count('PASS (part)')} pass in part, ${count('FAIL')} fail, ${count('BLOCKED')} not judged.`);
    console.log(`Results: ${join('.tmp', 'live-sit', 'results', 'latest.md')}`);
    process.exitCode = count('FAIL') ? 1 : 0;
  } finally { await sessions.closeAll(); turn.release(); }
}

// Windows may spell the same path with another letter case.
const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && samePath(resolve(process.argv[1]), fileURLToPath(import.meta.url))) main(process.argv.slice(2)).catch((error) => { console.error(redact(error.message)); process.exitCode = 1; });
