import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
  Billing lives in Settings (owner, 30 Nov 2026): "A brand who has never done
  store setup should not be allowed around the studio". Billing may lead such a
  brand only to store setup, never to other Studio routes.
*/
const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs
  .readFileSync(path.join(here, '../pages/settings/SubscriptionBillingSettings.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('billing without a finished store', () => {
  it('locks only on an explicit unfinished store', () => {
    expect(source).toContain('const storeLocked = store.data?.isSetupComplete === false;');
    expect(source).toContain("const backToStudio = !storeLocked && params.get('from') === 'studio';");
  });

  it('goes back to Settings unless a set-up brand came from Studio', () => {
    expect(source).toContain("to={backToStudio ? '/studio?tab=store' : '/settings'}");
    expect(source).not.toContain('to="/studio?tab=store"');
  });

  it('hides the custom order queue link and offers setup instead of verification', () => {
    expect(source).toMatch(/\{storeLocked \? null : \(\s*<div[^>]*>\s*<Link[\s\S]*?to="\/studio\?tab=orders&orderTab=custom"/);
    expect(source).toMatch(
      /\) : storeLocked \? \([\s\S]*?navigate\('\/studio\/store\/essentials'\)[\s\S]*?\) : !isBrandVerified \? \(/,
    );
  });
});
