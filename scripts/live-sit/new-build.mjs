// Replays the demo bugs by themselves when a new web build is live on SIT.
// Made to sit in a queue that calls it again and again: with nothing new it reads
// one small file and stops, and otherwise it does a few replays and leaves the
// rest for the next call, so other flows in the same queue keep their turn.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_ORIGIN } from './guard.mjs';
import { redact } from './redact.mjs';

const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };

export async function liveWebBuild() {
  const answer = await fetch(`${SITE_ORIGIN}/version.json?t=${Date.now()}`, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  return answer.ok ? String((await answer.json()).buildId ?? '') || null : null;
}

/**
 * Brings the runner's own folder up to the latest SIT, so a replay merged together
 * with its fix is there when the fix goes live. It only ever moves a separate
 * worktree that has no branch and no local change. Anything else is left alone.
 */
export function followSit(folder, git = (...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'ignore'] }).trim()) {
  try {
    if (git('rev-parse', '--absolute-git-dir') === git('rev-parse', '--path-format=absolute', '--git-common-dir')) return 'kept: not a separate worktree';
    if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'HEAD') return 'kept: a branch is checked out';
    if (git('status', '--porcelain', '--untracked-files=no')) return 'kept: files here were changed by hand';
    git('fetch', '--quiet', 'origin', 'SIT');
    const [here, sit] = [git('rev-parse', 'HEAD'), git('rev-parse', 'FETCH_HEAD')];
    if (here === sit) return 'current';
    git('checkout', '--quiet', '--detach', sit);
    return 'moved';
  } catch { return 'kept: git gave no clear answer'; }
}

const outcome = (flow) => (flow.checks.some((check) => !check.ok) ? 'FAIL' : flow.state === 'DONE' ? 'PASS' : 'BLOCKED');
const reasonOf = (flow) => flow.reason ?? flow.checks.filter((check) => !check.ok).map((check) => `${check.name}${check.detail ? ` (${check.detail})` : ''}`).slice(0, 3).join('; ');

/** What changed for a bug since the last time it could be judged. */
export function verdict(before, now) {
  if (now === 'BLOCKED') return 'NOT JUDGED';
  if (now === 'PASS') return before === 'FAIL' ? 'FIXED' : 'GONE';
  return before === 'PASS' ? 'CAME BACK' : 'STILL THERE';
}

function writeBoard(home) {
  const files = readdirSync(home).filter((name) => /^replays-\w+\.json$/.test(name));
  const rows = files.flatMap((name) => Object.values(read(join(home, name)).bugs ?? {})).sort((a, b) => a.bug.localeCompare(b.bug, 'en', { numeric: true }));
  const clean = (text) => String(text ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ');
  mkdirSync(join(home, 'results'), { recursive: true });
  writeFileSync(join(home, 'results', 'bugs.md'), ['# Demo bugs, replayed on SIT', '', '| Bug | Checklist line | Now | Web build | When (UTC) | What | Why |', '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row.bug} | ${row.line ?? 'none'} | ${row.verdict} | ${row.build} | ${row.at.slice(0, 16).replace('T', ' ')} | ${clean(row.title)} (${row.role}) | ${clean(row.why)} |`), ''].join('\n'));
}

export async function replayNewBuild({ home, roles, flows, run, readBuild = liveWebBuild, follow = () => 'current', say = console.log, atATime = 14 }) {
  const build = await readBuild().catch(() => null);
  if (!build) { say('BLOCKED new-build  weaz.me did not say which build is live.'); return 'unknown'; }
  mkdirSync(home, { recursive: true });
  const fileOf = (role) => join(home, `replays-${role}.json`);
  const states = Object.fromEntries(roles.map((role) => [role, { bugs: {}, ...read(fileOf(role)) }]));
  const save = (role) => writeFileSync(fileOf(role), JSON.stringify(states[role], null, 2));
  if (roles.some((role) => states[role].followed !== build)) {
    const moved = follow();
    for (const role of roles) { states[role].followed = build; save(role); }
    if (moved === 'moved') return 'moved';
    if (moved !== 'current') say(`Note: the runner was not updated from SIT, ${moved.replace('kept: ', '')}.`);
  }
  const past = (flow) => states[flow.role].bugs[flow.id];
  const mine = flows.filter((flow) => flow.bug && roles.includes(flow.role));
  const due = mine.filter((flow) => past(flow)?.build !== build).sort((a, b) => (past(a)?.judged === 'PASS') - (past(b)?.judged === 'PASS'));
  if (!due.length) {
    const still = mine.filter((flow) => past(flow)?.judged === 'FAIL').map((flow) => flow.bug);
    say(`PASS new-build  nothing new: build ${build} was already replayed. Still there: ${[...new Set(still)].join(', ') || 'none'}.`);
    return 'nothing new';
  }
  const batch = due.slice(0, atATime);
  const report = await run(batch);
  if (report.build !== build || report.buildChangedDuringRun) { say('BLOCKED new-build  the site changed during the replays. They run again next time.'); return 'changed'; }
  for (const flow of batch) {
    const result = report.flows.find((item) => item.id === flow.id);
    // Too many requests says nothing about the bug. It stays due, and the queue can see why.
    if (/\(429\)/.test(result?.reason ?? '')) say(`BLOCKED ${flow.bug}  ${result.reason}`);
    if (!result || /\(429\)/.test(result.reason ?? '')) continue;
    const now = outcome(result); const before = past(flow)?.judged ?? null;
    const row = { bug: flow.bug, line: flow.closes ?? null, role: flow.role, title: flow.title, build, at: new Date().toISOString(), verdict: verdict(before, now), judged: now === 'BLOCKED' ? before : now, why: now === 'PASS' ? '' : redact(reasonOf(result)) };
    states[flow.role].bugs[flow.id] = row;
    say(`${now} ${row.verdict} ${row.bug}${row.line ? ` (${row.line})` : ''} on build ${build}: ${flow.title}${row.why ? `. ${row.why}` : ''}`);
  }
  for (const role of roles) save(role);
  writeBoard(home);
  if (due.length > batch.length) say(`${due.length - batch.length} replays are left for the next turn.`);
  return 'replayed';
}
