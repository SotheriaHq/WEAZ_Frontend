import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { NIGERIA_LGAS } from '@/data/nigeriaLgas';
import {
  buildBrandLocationPatch,
  isAreaOutsideState,
  isKnownNigerianAreaOutsideCountry,
  isKnownNigerianAreaOutsideState,
  knownAreasForState,
  resolveOwnerBrandLocation,
} from './locationConsistency';

describe('location consistency', () => {
  it('finds the areas of a Nigerian state with or without "State"', () => {
    expect(knownAreasForState('Nigeria', 'Lagos')).toContain('Ikeja');
    expect(knownAreasForState('Nigeria', 'Lagos State')).toContain('Ikeja');
  });

  it('flags an area saved under the wrong state', () => {
    expect(isAreaOutsideState('Nigeria', 'Bayelsa State', 'Ikeja')).toBe(true);
    expect(isAreaOutsideState('Nigeria', 'Bayelsa', 'Ikeja')).toBe(true);
  });

  it('accepts an area that belongs to its state, ignoring case and spaces', () => {
    expect(isAreaOutsideState('Nigeria', 'Lagos State', 'ikeja')).toBe(false);
    expect(isAreaOutsideState('Nigeria', 'Lagos', '  Eti-Osa ')).toBe(false);
  });

  it('never blocks when there is no list or no city', () => {
    expect(isAreaOutsideState('Nigeria', 'Bayelsa', '')).toBe(false);
    expect(isAreaOutsideState('Nigeria', '', 'Ikeja')).toBe(false);
    expect(isAreaOutsideState('Atlantis', 'North', 'Ikeja')).toBe(false);
  });
});


describe('canonical owner brand location tuple', () => {
  const stale = { brandCountry: 'Nigeria', brandState: 'Lagos State', brandCity: 'Eti-Osa' };
  it('never resurrects cached children from a canonical country-only response', () => {
    expect(resolveOwnerBrandLocation({ country: 'American Samoa', state: null, city: null, location: 'American Samoa' }, stale))
      .toEqual({ country: 'American Samoa', state: null, city: null, location: 'American Samoa' });
    expect(resolveOwnerBrandLocation({ country: null, state: null, city: null, location: null }, stale))
      .toEqual({ country: null, state: null, city: null, location: '' });
  });
  it('uses the entire cached tuple only when no canonical profile exists', () => {
    expect(resolveOwnerBrandLocation(null, stale))
      .toEqual({ country: 'Nigeria', state: 'Lagos State', city: 'Eti-Osa', location: 'Eti-Osa, Lagos State, Nigeria' });
  });
  it('does not resubmit an unchanged historical mismatch, including case and space edits', () => {
    const historical = { ...stale, brandCountry: 'American Samoa' };
    expect(buildBrandLocationPatch(historical, historical)).toEqual({});
    expect(buildBrandLocationPatch(historical, { ...historical, brandState: '  lagos  state ' })).toEqual({});
  });
  it('transmits explicit null descendants for deliberate parent changes and a single field for city clear', () => {
    expect(buildBrandLocationPatch(stale, { brandCountry: 'American Samoa', brandState: '', brandCity: '' }))
      .toEqual({ brandCountry: 'American Samoa', brandState: null, brandCity: null });
    expect(buildBrandLocationPatch(stale, { ...stale, brandState: 'Ogun State', brandCity: '' }))
      .toEqual({ brandState: 'Ogun State', brandCity: null });
    expect(buildBrandLocationPatch(stale, { ...stale, brandCity: '' })).toEqual({ brandCity: null });
  });
  it('rejects only a known Nigerian state and area pair under a recognized different country', () => {
    expect(isKnownNigerianAreaOutsideCountry('American Samoa', 'Lagos State', 'Eti-Osa')).toBe(true);
    expect(isKnownNigerianAreaOutsideCountry('AS', 'lagos state', ' Eti - Osa ')).toBe(true);
    expect(isKnownNigerianAreaOutsideCountry('Ghana', 'FCT', 'Abaji')).toBe(true);
    expect(isKnownNigerianAreaOutsideCountry('AS', 'lagos state', 'Eti Osa')).toBe(true);
    expect(isKnownNigerianAreaOutsideCountry('AS', 'lagos state', 'Eti–Osa')).toBe(true);
    expect(isKnownNigerianAreaOutsideCountry('Nigeria', 'Lagos State', 'Eti-Osa')).toBe(false);
    expect(isKnownNigerianAreaOutsideCountry('Atlantis', 'Lagos State', 'Eti-Osa')).toBe(false);
    expect(isKnownNigerianAreaOutsideCountry('American Samoa', 'Lagos State', 'Unknown area')).toBe(false);
    expect(isKnownNigerianAreaOutsideCountry('American Samoa', 'Lagos State', '')).toBe(false);
  });
  it('rejects a known area only in a different known Nigerian state, preserving free text', () => {
    expect(isKnownNigerianAreaOutsideState('Nigeria', 'Ogun', 'Eti-Osa')).toBe(true);
    expect(isKnownNigerianAreaOutsideState('NG', 'Ogun State', 'Eti–Osa')).toBe(true);
    expect(isKnownNigerianAreaOutsideState('Nigeria', 'Lagos State', 'Eti Osa')).toBe(false);
    expect(isKnownNigerianAreaOutsideState('NG', 'Abuja FCT', 'Abaji')).toBe(false);
    expect(isKnownNigerianAreaOutsideState('Nigeria', 'Lagos State', 'Unlisted Place')).toBe(false);
    expect(isKnownNigerianAreaOutsideState('Nigeria', 'Unlisted State', 'Eti-Osa')).toBe(false);
    expect(isKnownNigerianAreaOutsideState('Ghana', 'Ogun State', 'Eti-Osa')).toBe(false);
  });
  it('keeps the shared offline Nigerian area dataset in sync with the backend known-relationship guard', () => {
    // Digest of existing bundled Web location facts, mirrored in the backend
    // for deterministic validation without an external lookup.
    const canonical = JSON.stringify(Object.entries(NIGERIA_LGAS)
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([state, lgas]) => [state, [...lgas].sort()]));
    expect(createHash('sha256').update(canonical).digest('hex'))
      .toBe('f703bca32053520103d9f7d580d71e3aea6d5411ba6fd7335a919f1318e5a5ca');
  });
});
