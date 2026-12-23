import { describe, expect, it } from 'vitest';
import { generateUserUid, canonicalProfileUid, isProfileUid, matchesProfileUid } from '@/utils/userUid';

describe('generateUserUid', () => {
  it('opens with AR, carries the account initial, and closes with U', () => {
    const uid = generateUserUid('user-1', 'Jayden');

    expect(uid).toMatch(/^AR[A-Z]\d{10}U$/);
    expect(uid.startsWith('ARJ')).toBe(true);
    expect(uid.endsWith('U')).toBe(true);
  });

  it('is deterministic for the same inputs', () => {
    expect(generateUserUid('user-1', 'Jayden')).toBe(generateUserUid('user-1', 'Jayden'));
  });

  it('keeps distinct payloads for these example inputs', () => {
    expect(generateUserUid('user-1', 'Jayden')).not.toBe(generateUserUid('user-2', 'Jayden'));
  });

  it.each([
    ['', 'missing name'],
    ['   ', 'blank name'],
    ['9Lives', 'leading digit'],
    ['🔥Brand', 'leading emoji'],
    ['真', 'non-Latin script'],
  ])('falls back to X for %s (%s)', (firstName) => {
    const uid = generateUserUid('user-3', firstName);

    expect(uid).toMatch(/^AR[A-Z]\d{10}U$/);
    expect(uid.charAt(2)).toBe('X');
  });

  it('lowercases are raised to the initial slot', () => {
    expect(generateUserUid('user-4', 'nuel').charAt(2)).toBe('N');
  });

  it('uses 14 characters with the unchanged initial and digit payload', () => {
    expect(generateUserUid('user-5', 'Shawn')).toHaveLength(14);
  });
});

describe('profile UID branding compatibility', () => {
  it.each([
    ['user-1', 'Jayden', 'WIEJ8545654785Z', 'ARJ8545654785U'],
    ['user-3', '真', 'WIEX8369018505Z', 'ARX8369018505U'],
    ['user-4', 'nuel', 'WIEN4747616729Z', 'ARN4747616729U'],
  ])('preserves existing payload %s', (id, name, legacy, canonical) => {
    expect(generateUserUid(id, name)).toBe(canonical);
    expect(canonicalProfileUid(legacy)).toBe(canonical);
    expect(canonicalProfileUid(canonical)).toBe(canonical);
    expect(matchesProfileUid(legacy, canonical)).toBe(true);
    expect(matchesProfileUid(canonical, legacy)).toBe(true);
    expect(isProfileUid(legacy)).toBe(true);
  });

  it.each(['ARJ8545654785Z','WIEJ8545654785U','arj8545654785u','AR8545654785U',' ARJ8545654785U','',null])('rejects malformed alias %p', (alias) => {
    expect(canonicalProfileUid(alias)).toBeNull();
    expect(matchesProfileUid(alias, 'ARJ8545654785U')).toBe(false);
    expect(matchesProfileUid(alias, alias)).toBe(false);
  });

  it('never accepts a different payload', () => {
    expect(matchesProfileUid('WIEA0987654321Z', 'ARS0123456789U')).toBe(false);
  });
});
