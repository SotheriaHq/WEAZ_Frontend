import { describe, expect, it } from 'vitest';
import { generateUserUid } from '@/utils/userUid';

describe('generateUserUid', () => {
  it('opens with WIE, carries the account initial, and closes with Z', () => {
    const uid = generateUserUid('user-1', 'Jayden');

    expect(uid).toMatch(/^WIE[A-Z]\d{10}Z$/);
    expect(uid.startsWith('WIEJ')).toBe(true);
    expect(uid.endsWith('Z')).toBe(true);
  });

  it('is stable for the same account', () => {
    expect(generateUserUid('user-1', 'Jayden')).toBe(generateUserUid('user-1', 'Jayden'));
  });

  it('separates different accounts', () => {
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

    expect(uid).toMatch(/^WIE[A-Z]\d{10}Z$/);
    expect(uid.charAt(3)).toBe('X');
  });

  it('lowercases are raised to the initial slot', () => {
    expect(generateUserUid('user-4', 'nuel').charAt(3)).toBe('N');
  });

  it('keeps the 15-character width the layouts were built around', () => {
    expect(generateUserUid('user-5', 'Shawn')).toHaveLength(15);
  });
});
