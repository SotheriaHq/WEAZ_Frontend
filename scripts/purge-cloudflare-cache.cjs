#!/usr/bin/env node

const CF_API = 'https://api.cloudflare.com/client/v4';

const token = String(process.env.CF_API_TOKEN || '').trim();
const zoneId = String(process.env.CF_ZONE_ID || '').trim();
const accountId = String(process.env.CF_ACCOUNT_ID || '').trim();
const projectName = String(process.env.CF_PAGES_PROJECT_NAME || '').trim();
const waitSha = String(process.env.CF_WAIT_COMMIT_SHA || '').trim().toLowerCase();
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
    const detail = JSON.stringify(body.errors || body || {}, null, 2);
    throw new Error(`Cloudflare API ${response.status} ${path}: ${detail}`);
  }
  return body;
}

function normalizeSha(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function deploymentMatchesSha(deployment, sha) {
  if (!deployment || !sha) return false;
  const candidates = [
    deployment.deployment_trigger?.metadata?.commit_hash,
    deployment.build_config?.commit_hash,
    deployment.source?.config?.production_branch &&
      deployment.deployment_trigger?.metadata?.commit_hash,
  ]
    .map(normalizeSha)
    .filter(Boolean);

  return candidates.some(
    (candidate) => candidate === sha || candidate.startsWith(sha) || sha.startsWith(candidate),
  );
}

async function waitForPagesDeploy(sha) {
  if (!accountId || !projectName) {
    fail('CF_ACCOUNT_ID and CF_PAGES_PROJECT_NAME are required when waiting for a release. No cache was purged.');
  }

  const deadline = Date.now() + waitTimeoutSec * 1000;
  console.log(
    `[purge-cloudflare] Waiting up to ${waitTimeoutSec}s for Pages project "${projectName}" deploy of ${sha}…`,
  );

  while (Date.now() < deadline) {
    let body;
    try {
      body = await cfFetch(
        `/accounts/${accountId}/pages/projects/${encodeURIComponent(projectName)}/deployments?per_page=10`,
      );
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
    const deployments = Array.isArray(body.result) ? body.result : [];
    const match = deployments.find((d) => d.environment === 'production' && deploymentMatchesSha(d, sha));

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
      console.log('[purge-cloudflare] Matching deployment not listed yet…');
    }

    await new Promise((r) => setTimeout(r, waitPollSec * 1000));
  }

  fail(
    `Timed out waiting for Pages deploy of ${sha}. Check the Cloudflare Pages dashboard, then re-run this workflow.`,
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
