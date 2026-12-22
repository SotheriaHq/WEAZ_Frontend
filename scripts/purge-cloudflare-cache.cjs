#!/usr/bin/env node

const CF_API = 'https://api.cloudflare.com/client/v4';

const token = String(process.env.CF_API_TOKEN || '').trim();
const zoneId = String(process.env.CF_ZONE_ID || '').trim();
const accountId = String(process.env.CF_ACCOUNT_ID || '').trim();
const projectName = String(process.env.CF_PAGES_PROJECT_NAME || '').trim();
const waitSha = String(process.env.CF_WAIT_COMMIT_SHA || '').trim().toLowerCase();
const waitBranch = String(process.env.CF_WAIT_BRANCH || process.env.GITHUB_REF_NAME || '').trim();
const DEPLOYMENTS_PER_PAGE = 25;
const MAX_DEPLOYMENT_PAGES = 8;
const waitTimeoutSec = Number(process.env.CF_WAIT_TIMEOUT_SEC || 600) || 600;
const waitPollSec = Number(process.env.CF_WAIT_POLL_SEC || 15) || 15;
const purgeEverything =
  String(process.env.CF_PURGE_EVERYTHING || '')
    .trim()
    .toLowerCase() === 'true';
const hosts = String(process.env.CF_PURGE_HOSTS || 'weaz.me,www.weaz.me')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

function fail(message) {
  console.error(`[purge-cloudflare] ERROR: ${message}`);
  process.exit(1);
}

async function cfFetch(path, init = {}) {
  const response = await fetch(`${CF_API}${path}`, {
    ...init,
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const codes = Array.isArray(body.errors) ? body.errors.map(error => error?.code).filter(Number.isInteger) : [];
    const operation = path.includes('/deployments') ? 'Pages deployment list' : path.endsWith('/purge_cache') ? 'cache purge' : 'token verification';
    throw new Error(`Cloudflare API ${response.status} ${operation}${codes.length ? ` (codes: ${codes.join(', ')})` : ''}`);
  }
  return body;
}

function normalizeSha(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function deploymentMatchesSha(deployment, sha, expectedBranch = '', expectedProject = '') {
  if (!deployment || !/^[a-f0-9]{40}$/.test(normalizeSha(sha))) return false;
  const metadata = deployment.deployment_trigger?.metadata;
  if (deployment.environment !== 'production' || metadata?.commit_dirty === true) return false;
  if (expectedBranch && metadata?.branch !== expectedBranch) return false;
  if (expectedBranch && deployment.source?.config?.production_branch && deployment.source.config.production_branch !== expectedBranch) return false;
  if (expectedProject && deployment.project_name && deployment.project_name !== expectedProject) return false;
  return normalizeSha(metadata?.commit_hash) === normalizeSha(sha);
}

async function findProductionDeployment(sha, deadline) {
  let scanned = 0;
  let pages = 0;
  let last = null;
  let capped = false;
  for (let page = 1; page <= MAX_DEPLOYMENT_PAGES && Date.now() < deadline; page += 1) {
    const body = await cfFetch(
      `/accounts/${accountId}/pages/projects/${encodeURIComponent(projectName)}/deployments?env=production&per_page=${DEPLOYMENTS_PER_PAGE}&page=${page}`,
    );
    if (!Array.isArray(body.result)) throw new Error('Cloudflare returned an invalid Pages deployment list. No cache was purged.');
    const deployments = body.result;
    pages += 1;
    scanned += deployments.length;
    if (!last) last = deployments.find(d => d.environment === 'production') || null;
    const match = deployments.find(d => deploymentMatchesSha(d, sha, waitBranch, projectName));
    if (match && Date.now() < deadline) return { match, scanned, pages, capped: false, last };
    const totalPages = Number(body.result_info?.total_pages);
    if (deployments.length < DEPLOYMENTS_PER_PAGE || (Number.isInteger(totalPages) && totalPages > 0 && page >= totalPages)) {
      return { match: null, scanned, pages, capped: false, last };
    }
    capped = page === MAX_DEPLOYMENT_PAGES;
  }
  return { match: null, scanned, pages, capped, last };
}

async function waitForPagesDeploy(sha) {
  if (!accountId || !projectName) {
    fail('CF_ACCOUNT_ID and CF_PAGES_PROJECT_NAME are required when waiting for a release. No cache was purged.');
  }

  if (!/^[a-f0-9]{40}$/.test(sha)) fail('CF_WAIT_COMMIT_SHA must be an exact full 40-character Git commit SHA. No cache was purged.');
  if (!waitBranch) fail('CF_WAIT_BRANCH or GITHUB_REF_NAME is required when waiting for a release. No cache was purged.');
  if (!['SIT', 'main'].includes(waitBranch)) fail('Release waiting is limited to the configured SIT or main branch. No cache was purged.');
  const deadline = Date.now() + waitTimeoutSec * 1000;
  console.log(
    `[purge-cloudflare] Waiting up to ${waitTimeoutSec}s for Pages project "${projectName}" branch=${waitBranch} deploy of ${sha}…`,
  );

  while (Date.now() < deadline) {
    let search;
    try {
      search = await findProductionDeployment(sha, deadline);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (/\b(401|403)\b/.test(detail)) {
        fail(
          [
            'Token is valid but cannot read this Pages project. Check, in order:',
            `  1. CF_ACCOUNT_ID (${accountId.slice(0, 6)}…) is the account that OWNS the Pages project,`,
            '     and is the account selected under the token\'s "Account Resources".',
            '  2. The token has Account → Cloudflare Pages → Read.',
            `  3. CF_PAGES_PROJECT_NAME ("${projectName}") matches Workers & Pages exactly.`,
            '',
            detail,
          ].join('\n'),
        );
      }
      throw error;
    }
    const { match, scanned, pages, capped, last } = search;

    if (match) {
      const stage = match.latest_stage?.name || match.stage || 'unknown';
      const status = match.latest_stage?.status || match.status || 'unknown';
      console.log(`[purge-cloudflare] Found deployment ${match.id}: stage=${stage} status=${status}`);

      if (stage === 'deploy' && status === 'success' && match.is_skipped !== true) {
        console.log('[purge-cloudflare] Pages deploy is live.');
        return;
      }
      if (match.is_skipped === true || ['failure', 'canceled', 'cancelled', 'skipped'].includes(status)) {
        fail(`Pages deploy ${match.id} ended with status=${status}`);
      }
    } else {
      const metadata = last?.deployment_trigger?.metadata;
      const recentSha = normalizeSha(metadata?.commit_hash);
      const shortSha = /^[a-f0-9]{40}$/.test(recentSha) ? recentSha.slice(0, 12) : 'unavailable';
      const recentBranch = typeof metadata?.branch === 'string' && /^[A-Za-z0-9._/-]{1,64}$/.test(metadata.branch) ? metadata.branch : 'unavailable';
      const stage = last?.latest_stage?.name || 'unknown';
      const status = last?.latest_stage?.status || 'unknown';
      console.log(`[purge-cloudflare] Exact production deployment not listed: examined ${scanned} result(s) over ${pages} page(s)${capped ? ' (search capped)' : ''}; first production branch=${recentBranch} commit=${shortSha} stage=${stage} status=${status}.`);
    }

    await new Promise((r) => setTimeout(r, waitPollSec * 1000));
  }

  fail(
    `Timed out finding a successful exact Pages production deployment for ${waitBranch} at ${sha}. Check the configured project dashboard for that full SHA, production branch, skipped build, or build failure. No cache was purged.`,
  );
}

async function purgeCache() {
  const payload = purgeEverything
    ? { purge_everything: true }
    : { hosts };

  console.log(
    `[purge-cloudflare] Purging zone ${zoneId}: ${
      purgeEverything ? 'purge_everything' : `hosts=${hosts.join(',')}`
    }`,
  );

  const body = await cfFetch(`/zones/${zoneId}/purge_cache`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  console.log('[purge-cloudflare] Purge accepted:', JSON.stringify(body.result || body));
}

async function assertTokenUsable() {
  let verified;
  try {
    verified = await cfFetch('/user/tokens/verify');
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(
      [
        'CF_API_TOKEN was rejected by Cloudflare — the token value is wrong, expired, or revoked.',
        'This is NOT a permissions problem; /user/tokens/verify requires no scopes.',
        '',
        'Set it with the NAME first and the value at the prompt, never inline:',
        '  gh secret set CF_API_TOKEN --repo <owner>/<repo>',
        '',
        'If `gh secret list` shows a secret whose name looks like CFUT_… then the',
        'token was passed as the secret name. Delete it and revoke that token —',
        'secret NAMES are not encrypted.',
        '',
        detail,
      ].join('\n'),
    );
  }

  const status = verified?.result?.status;
  if (status && status !== 'active') {
    fail(`CF_API_TOKEN status is "${status}", not "active".`);
  }
  console.log('[purge-cloudflare] Token verified (status=active).');
}

async function main() {
  if (!token) fail('CF_API_TOKEN is required');
  if (!zoneId) fail('CF_ZONE_ID is required');

  await assertTokenUsable();

  if (!waitSha && process.env.GITHUB_ACTIONS === 'true') fail('A full release SHA is required in CI; no cache was purged.');
  if (waitSha) {
    await waitForPagesDeploy(waitSha);
  } else {
    console.log('[purge-cloudflare] No CF_WAIT_COMMIT_SHA — purging without waiting for Pages.');
  }

  await purgeCache();
  console.log('[purge-cloudflare] Done. Edge should serve the new frontend build immediately.');
}

module.exports = { main, deploymentMatchesSha };
if (require.main === module) {
  main().catch((error) => {
    fail(error instanceof Error ? error.message : String(error));
  });
}
