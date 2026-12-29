// Runs every flow in a real browser against the stand-in. Needs a browser but no
// network; skipped where no browser is installed.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FLOWS, runFlows, selectFlows } from '../run.mjs';
import { createPacer, createSessions } from '../session.mjs';
import { standIn } from './stand-in.mjs';

async function rehearse({ faults = {}, flows = FLOWS, writes = true, brands = ['standin-brand'] } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'live-sit-'));
  const site = standIn({ faults });
  for (const role of ['shopper', 'brand', 'admin']) mkdirSync(join(home, 'profiles', role), { recursive: true });
  writeFileSync(join(home, 'config.json'), JSON.stringify({ syntheticBrands: brands }));
  const sessions = await createSessions({ home, pace: createPacer({ atOnce: 6, gapMs: 0 }), transport: site.transport, renewalsPerMinute: 100 });
  try {
    const report = await runFlows({ flows, sessions, home, writes, say: () => {} });
    const files = readFileSync(join(home, 'results', 'latest.md'), 'utf8') + readFileSync(join(home, 'results', `${report.runId}.json`), 'utf8');
    return { report, site, files, line: (name) => report.lines.find((entry) => entry.line === name), flow: (id) => report.flows.find((item) => item.id === id) };
  } finally { await sessions.closeAll(); rmSync(home, { recursive: true, force: true }); }
}

const browser = await createSessions({ home: mkdtempSync(join(tmpdir(), 'live-sit-')), transport: standIn().transport })
  .then(async (sessions) => { try { await sessions.get('guest'); return true; } finally { await sessions.closeAll(); } }).catch((error) => { console.log(`No browser: ${error.message}`); return false; });
if (process.env.CI && !browser) throw new Error('The build server must have a browser for this test.');

test('a healthy site passes every flow and leaves nothing behind', { skip: !browser }, async () => {
  const { report, site, files } = await rehearse();
  const problems = report.flows.flatMap((flow) => [...(flow.state === 'DONE' ? [] : [`${flow.id}: ${flow.state} ${flow.reason}`]), ...flow.checks.filter((check) => !check.ok).map((check) => `${flow.id}: ${check.name} ${check.detail ?? ''}`)]);
  assert.deepEqual(problems, []);
  // SIT allows ten session renewals a minute per network address, shared with every other open window.
  assert.ok(site.renewals.count >= 4 && site.renewals.count <= 7, `${site.renewals.count} session renewals`);
  assert.equal(report.leftBehind.length, 0);
  assert.equal(site.records.size, 0);
  assert.ok(site.writes.every((write) => /^(POST|PATCH|DELETE) \/(products|designs|store-collections)/.test(write)), site.writes.join('\n'));
  assert.ok(!files.includes('@fixture.invalid') && !files.includes('2348000000000'));
});

const PLANTED = [
  ['switchLies', 'shopper-notification-choices'], ['anyPayout', 'brand-payout-screens'], ['lateCancel', 'shopper-cancel-window'], ['lateUnmarked', 'admin-dispute-deadlines'], ['wrongCount', 'admin-dispute-deadlines'], ['deafTab', 'admin-dispute-deadlines'], ['wideAdmin', 'admin-phone-pages'],
  ['stageStuck', 'guest-runway-stage'], ['losesPlace', 'guest-runway-stage'], ['noSkip', 'guest-runway-guide'], ['greyPrice', 'guest-price-colour'], ['purpleOld', 'guest-price-colour'], ['ringField', 'guest-quiet-fields'],
  ['faintTyping', 'replay-v1-1'], ['faintHint', 'replay-v1-1'], ['litPhoto', 'replay-v1-2'], ['litSpot', 'replay-v1-2'], ['brokenRange', 'replay-v1-4'], ['soundCovers', 'replay-v1-5'], ['cueCovers', 'replay-v1-8'], ['halfBanner', 'replay-v1-10'], ['litColour', 'replay-v1-12'], ['squarePhoto', 'replay-v1-13'],
  ['anyonesQueue', 'shopper-offline-stays-owners'], ['staffIds', 'shopper-staff-steps'], ['staffIds', 'brand-staff-steps'], ['neverLate', 'brand-late-order-words'], ['alwaysLate', 'brand-late-order-words'], ['calledOpen', 'guest-store-truth'], ['badgeOpen', 'guest-store-truth'], ['leftWaiting', 'brand-no-plan-payment-waiting'],
  ['publicEmail', 'guest-public-data'], ['openAdmin', 'guest-api-refused'], ['robots', 'guest-indexing'], ['confirmsOnLoad', 'guest-email-links'], ['wrongCountry', 'guest-brand-location'], ['plainBrandTitle', 'guest-brand-location'],
  ['sameTitles', 'shopper-titles'], ['wideProfile', 'shopper-profile-layout'], ['nairaCode', 'shopper-profile-layout'], ['brandEmail', 'shopper-order-privacy'], ['staffIds', 'shopper-order-privacy'], ['staffIds', 'brand-order-staff-ids'],
  ['reviewClash', 'shopper-order-reviews'], ['liveClock', 'shopper-ended-orders'], ['activeChip', 'shopper-ended-orders'], ['outageSignsOut', 'shopper-survives-outage'], ['rawWords', 'brand-order-display'], ['disagree', 'everyone-agrees'], ['focusLost', 'shopper-dialogs'], ['unmasked', 'brand-contact-mask'], ['wrongBalance', 'brand-finance-figures'],
  ['deadLink', 'brand-store-settings'], ['openUnapproved', 'brand-store-open-truth'], ['riskHidden', 'admin-risk-card'], ['draftLeaks', 'brand-design-lifecycle'], ['restorePublishes', 'brand-product-lifecycle'],
  ['oldBandLabel', 'replay-d2-01'], ['sizePicked', 'replay-d2-14'], ['stillActive', 'replay-lc-04-shopper'], ['stillActive', 'replay-lc-04-brand'], ['stillActive', 'replay-lc-04-admin'], ['menuStays', 'replay-d2-04'], ['plainGuestTitles', 'replay-d2-09'], ['plainLegalTitle', 'replay-d2-25'],
  ['plainTerms', 'replay-d2-17'], ['deadEnd', 'replay-d2-20'], ['oldDate', 'replay-d2-12'], ['certified', 'replay-d2-18'], ['greyColours', 'replay-d2-03'], ['namelessPrice', 'replay-d2-06'], ['backLeaves', 'replay-d2-13'], ['backLeaves', 'replay-lc-03'], ['sameButtons', 'replay-lc-10'], ['forgetsPage', 'replay-lc-12'], ['tabNeeded', 'replay-lc-13'], ['rawFinance', 'replay-lc-16'], ['plainLegalTitle', 'replay-lc-17'], ['optOutLost', 'replay-web-557'],
  ['missingPages', 'replay-d2-48'], ['missingPages', 'replay-d2-49'], ['missingPages', 'replay-d2-37'], ['menuLoose', 'replay-d2-46'], ['hiddenWords', 'replay-d2-36'], ['codeInPolicy', 'replay-d2-41'], ['codeInPolicy', 'replay-d2-44'], ['faintHint', 'replay-d2-39'], ['wrongRail', 'replay-d2-38'],
  ['noWayIn', 'replay-d2-40'], ['bagReloads', 'replay-d2-42'], ['glassTour', 'replay-d2-11'], ['sizeGap', 'replay-d2-50'], ['fewFilters', 'replay-d2-15'], ['farSeal', 'replay-d2-21'], ['coversHeart', 'replay-d2-22'], ['innerWords', 'replay-d2-24'], ['sellerButtons', 'replay-d2-26'], ['twoSorts', 'replay-d2-29'],
  ['sortUnnamed', 'replay-d2-35'], ['opensLow', 'replay-d2-31'], ['flashesGuest', 'replay-d2-43'], ['flashesGuest', 'replay-lc-11'], ['pipes', 'replay-lc-05'], ['oldFeeWords', 'replay-lc-07'], ['rawTimeline', 'replay-lc-09'], ['twoRefunds', 'replay-lc-14'], ['deafSearch', 'replay-lc-06'], ['deafSearch', 'replay-lc-19'],
  ['sortOff', 'replay-d2-79'], ['twoNumbers', 'replay-d2-92'], ['bagToRunway', 'replay-d2-103'], ['staffEmails', 'replay-d2-105'], ['unfinished', 'replay-d2-108'], ['deadMenu', 'replay-d2-113'], ['loosePanels', 'replay-d2-110'], ['looseBag', 'replay-d2-112'], ['deafKeys', 'replay-d2-114'], ['dropsFocus', 'replay-pc-e7'], ['uncounted', 'replay-d2-118'], ['stackedRange', 'replay-d2-120'], ['nameTwice', 'replay-d2-121'], ['sellerReplies', 'replay-d2-123'], ['cutNotice', 'replay-d2-125'], ['bareCollection', 'replay-d2-128'], ['mixedSizes', 'replay-d2-130'], ['silentHome', 'replay-d2-132'], ['calledReady', 'replay-d2-133'], ['fitsLost', 'replay-d2-134'], ['twoAts', 'replay-d2-135'], ['twoAnswers', 'replay-d2-137'], ['brandSwitches', 'replay-d2-138'], ['staysOpen', 'replay-pc-d13'], ['quietSort', 'replay-pc-d15'], ['lockWords', 'replay-pc-d16'], ['keepsWorking', 'replay-pc-d17'], ['badRequest', 'replay-pc-d20'], ['noPhoto', 'replay-d2-140'], ['lateReport', 'replay-d2-143'], ['ticked', 'replay-d2-154'], ['typo', 'replay-d2-164'], ['notFrozen', 'replay-pc-e10'], ['datesMixed', 'shopper-order-dates'], ['keepsPlace', 'brand-queue-in-order'],
  ['wrongTotal', 'shopper-payments-add-up'], ['wrongReceipt', 'shopper-payments-add-up'], ['paidTwice', 'shopper-payments-add-up'], ['oldHistory', 'shopper-payments-add-up'], ['lateRelease', 'shopper-release-on-time'], ['otherOrder', 'shopper-other-orders-refused'], ['lostNotice', 'shopper-notices-lead-somewhere'], ['lostNotice', 'brand-notices-lead-somewhere'],
  ['draftOpen', 'brand-hidden-records'], ['draftListed', 'brand-hidden-records'], ['hiddenPage', 'brand-hidden-records'], ['noReversal', 'brand-ledger-adds-up'], ['lostMoney', 'brand-ledger-adds-up'], ['releasedInDispute', 'brand-ledger-adds-up'], ['anyCity', 'brand-location-refused'],
  ['wrongSort', 'guest-market-order'], ['looseBand', 'guest-market-order'], ['soldOut', 'guest-market-order'], ['wrongFirst', 'guest-market-order'], ['closedSells', 'guest-closed-store'], ['refundDiffers', 'everyone-agrees-on-refunds'],
  ['staffSentAway', 'replay-d2-52'], ['faintButton', 'replay-d2-53'], ['echoTitle', 'replay-d2-55'], ['cutTable', 'replay-d2-58'], ['codedAudit', 'replay-d2-59'], ['pricingWord', 'replay-d2-65'], ['twoHeadings', 'replay-d2-71'], ['goldLinks', 'replay-d2-75'], ['brokenIcons', 'replay-lc-20'],
  ['emptyShelf', 'replay-d2-07'], ['wholeShelf', 'replay-d2-07'], ['namelessReview', 'replay-d2-170'], ['forgetsList', 'replay-d2-172'], ['plainOrderTitle', 'replay-d2-174'], ['reportLater', 'replay-d2-175'], ['guideBlocks', 'replay-d2-176'], ['namelessWindow', 'replay-d2-177'], ['windowDropsFocus', 'replay-d2-177'], ['silentRefund', 'replay-d2-178'], ['lateBrandTitle', 'replay-d2-186'], ['linkToNext', 'replay-d2-187'], ['staffWords', 'replay-d2-188'], ['emptyForm', 'replay-d2-191'], ['mouseOnly', 'replay-d2-192'], ['forgetsList', 'replay-d2-193'], ['chatRefused', 'replay-d2-194'], ['noWayToBrand', 'replay-d2-196'], ['unexplained', 'replay-d2-197'], ['sameSteps', 'replay-d2-199'], ['oldAddress', 'replay-d2-201'], ['cookiesDropFocus', 'replay-e11'],
];
test('each planted fault is caught by its flow', { skip: !browser, concurrency: 4 }, async (group) => {
  await Promise.all(PLANTED.map(([fault, id]) => group.test(`${id} fails on "${fault}"`, async () => {
    const { flow } = await rehearse({ faults: { [fault]: true }, flows: FLOWS.filter((item) => item.id === id) });
    assert.ok(flow(id).checks.some((check) => !check.ok), JSON.stringify(flow(id)));
  })));
});

test('a write with a lost answer is read back, never sent twice', { skip: !browser }, async () => {
  const flows = FLOWS.filter((item) => item.id === 'brand-product-lifecycle');
  const create = await rehearse({ faults: { lostCreate: true }, flows });
  assert.equal(create.site.writes.filter((write) => write === 'POST /products').length, 1);
  assert.equal(create.site.records.size, 0);
  const edit = await rehearse({ faults: { lostEdit: true }, flows });
  assert.equal(edit.site.writes.filter((write) => write.startsWith('PATCH')).length, 1);
  assert.ok(edit.flow('brand-product-lifecycle').checks.every((check) => check.ok), JSON.stringify(edit.flow('brand-product-lifecycle')));
});

test('without --writes, or on a brand not on the list, nothing is written', { skip: !browser }, async () => {
  const readOnly = await rehearse({ flows: selectFlows({ role: 'brand' }), writes: false });
  assert.deepEqual(readOnly.site.writes, []);
  const stranger = await rehearse({ flows: FLOWS.filter((item) => item.writes), brands: ['someone-else'] });
  assert.deepEqual(stranger.site.writes, []);
  assert.ok(stranger.report.flows.every((flow) => flow.state === 'BLOCKED'));
});
