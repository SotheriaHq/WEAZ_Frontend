import { describe, expect, it } from 'vitest';
import source from './EditProfileModal.tsx?raw';

describe('brand editor cannot imply private account phone is a business contact', () => {
  it('does not render account phone or submit the unsupported brand phone property', () => {
    expect(source).not.toMatch(/user\.phoneNumber|contactInfo\?\.phone|PhoneNumberField|phoneNumber\s*[:,]/);
    expect(source).toContain("socialFacebook: normalizeSocialLink('facebook', values.socialFacebook)");
    expect(source).toContain('brandApi.updateBrandProfile(user.id, payload)');
  });
});
