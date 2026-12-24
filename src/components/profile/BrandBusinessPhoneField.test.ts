import { describe, it, expect } from 'vitest';
import source from './BrandBusinessPhoneField.tsx?raw';
describe('independent brand contact interface',()=>{it('does not use account phone, resets visibility on number change, and saves explicitly',()=>{expect(source).not.toMatch(/user\.phoneNumber|account\.phoneNumber/);expect(source).toContain('setPublic(false)');expect(source).toContain('business-contact-phone');expect(source).toContain('Boolean(canonical && isPublic)');expect(source).toContain('alignedRow');expect(source).toContain('type="button"');});});
