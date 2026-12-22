import { describe, expect, it } from 'vitest';
import { resolvePublicBrandContactEmail } from './publicBrandContact';

describe('public brand contact email', () => {
  it('does not substitute a private registration email for missing public contact', () => {
    const contact = { email: 'registration@example.test', publicEmail: null };
    expect(resolvePublicBrandContactEmail(contact, false)).toBeNull();
    expect(resolvePublicBrandContactEmail(contact, true)).toBeNull();
  });

  it('uses the visitor API’s explicit public email only', () => {
    expect(resolvePublicBrandContactEmail({ publicEmail: ' hello@example.test ' }, false))
      .toBe('hello@example.test');
    expect(resolvePublicBrandContactEmail({ publicEmail: 'contact@brand.com' }, false)).toBeNull();
  });

  it('shows the owner public contact preview only when opted in', () => {
    expect(resolvePublicBrandContactEmail({ publicEmail: 'hello@example.test', contactEmailPublic: false }, true)).toBeNull();
    expect(resolvePublicBrandContactEmail({ publicEmail: 'hello@example.test' }, true)).toBeNull();
    expect(resolvePublicBrandContactEmail({ publicEmail: 'hello@example.test', contactEmailPublic: true }, true))
      .toBe('hello@example.test');
  });
});
