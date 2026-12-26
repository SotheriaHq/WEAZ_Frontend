import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupSetupKey } from './MfaSettingsPanel';

describe('authenticator setup key', () => {
  it('groups the key in fours for reading and typing without changing its characters', () => {
    expect(groupSetupKey('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');
    expect(groupSetupKey('JBSWY3DPEHPK3PX')).toBe('JBSW Y3DP EHPK 3PX');
    expect(groupSetupKey(' JBSW Y3DP ').replace(/ /g, '')).toBe('JBSWY3DP');
  });

  it('makes the purple key itself the copy control, with an open-in-app link', () => {
    const source = readFileSync('src/components/settings/MfaSettingsPanel.tsx', 'utf8');
    expect(source).toContain('aria-label="Copy setup key"');
    expect(source).toContain('<button type="button" data-setup-key=""');
    expect(source).toContain('📋');
    expect(source).toContain('var(--wiez-text-title');
    expect(source).toContain('Copied.');
    expect(source).toContain('navigator.clipboard.writeText(flow.setup?.secret');
    expect(source).toContain('href={flow.setup.uri}');
    expect(source).toContain('Open in authenticator app');
    expect(source).toContain('select-all');
  });
});
