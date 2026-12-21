import { describe, expect, it } from 'vitest';
import { signupPersonNameField } from './signupPersonName';

describe('signup person name fields', () => {
  it.each([
    ['  Ame\u0301lie  ', 'Amélie'],
    ['O’Connor-王', 'O’Connor-王'],
    ['O\'Brien', 'O\'Brien'],
    ['王', '王'],
    ['أحمد', 'أحمد'],
    ['Á'.repeat(100), 'Á'.repeat(100)],
  ])('passes backend-supported %s through as %s', (input, expected) => {
    expect(signupPersonNameField('First name').parse(input)).toBe(expected);
    expect(signupPersonNameField('Last name').parse(input)).toBe(expected);
  });

  it('preserves field-specific required feedback', () => {
    const first = signupPersonNameField('First name').safeParse('  ');
    const last = signupPersonNameField('Last name').safeParse('');
    expect(first.error?.issues[0].message).toBe('First name is required');
    expect(last.error?.issues[0].message).toBe('Last name is required');
  });
});
