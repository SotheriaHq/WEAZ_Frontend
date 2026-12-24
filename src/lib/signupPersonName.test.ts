import signupSource from '@/pages/SignUp.tsx?raw';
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
    ['𐐀'.repeat(100), '𐐀'.repeat(100)],
    ['Marie‐Claire', 'Marie‐Claire'],
  ])('passes backend-supported %s through as %s', (input, expected) => {
    expect(signupPersonNameField('First name').parse(input)).toBe(expected);
    expect(signupPersonNameField('Last name').parse(input)).toBe(expected);
  });

  it.each(['123', 'Bello2', '456', '---', '’', '💜', '-Bello', 'Bello\tAde'])('rejects invalid signup name %s', (value) => {
    for (const label of ['First name', 'Last name'] as const) {
      const result = signupPersonNameField(label).safeParse(value);
      expect(result.error?.issues[0].message).toBe(`${label} can only contain letters, spaces, apostrophes, or hyphens`);
    }
  });

  it('counts normalized Unicode code points and rejects names over the signup limit', () => {
    expect(signupPersonNameField('First name').safeParse('Á'.repeat(101)).error?.issues[0].message).toBe('First name must be at most 100 characters');
    expect(signupPersonNameField('Last name').safeParse('𐐀'.repeat(101)).error?.issues[0].message).toBe('Last name must be at most 100 characters');
    expect(signupPersonNameField('First name').parse('Ame\u0301lie')).toBe('Amélie');
  });

  it('validates both fields on change and exposes their field-specific inline messages', () => {
    expect(signupSource).toContain("register('firstName', { onChange: () => { void trigger('firstName'); } })");
    expect(signupSource).toContain("register('lastName', { onChange: () => { void trigger('lastName'); } })");
    expect(signupSource).toContain('errors.firstName.message');
    expect(signupSource).toContain('errors.lastName.message');
  });

  it('preserves field-specific required feedback', () => {
    const first = signupPersonNameField('First name').safeParse('  ');
    const last = signupPersonNameField('Last name').safeParse('');
    expect(first.error?.issues[0].message).toBe('First name is required');
    expect(last.error?.issues[0].message).toBe('Last name is required');
  });
});
