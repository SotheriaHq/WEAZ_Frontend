import { describe, expect, it } from 'vitest';
import { resolveSavedBrandLabel } from './savedBrandLabel';

describe('saved content author label', () => {
  const owner = { firstName: 'Private', lastName: 'Person', username: 'owner' };

  it('prefers the explicit brand label over any owner data', () => {
    expect(resolveSavedBrandLabel({ ...owner, brandFullName: 'Public Atelier' })).toBe('Public Atelier');
  });

  it('does not guess the brand from private owner fields', () => {
    expect(resolveSavedBrandLabel(owner)).toBe('Unknown');
    expect(resolveSavedBrandLabel({ ...owner, isBrand: true })).toBe('Unknown');
  });

  it('preserves an author name only for a confirmed non-brand account', () => {
    expect(resolveSavedBrandLabel({ ...owner, isBrand: false })).toBe('Private Person');
  });
});
