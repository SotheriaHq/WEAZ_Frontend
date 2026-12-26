import { describe, expect, it } from 'vitest';
import { isAreaOutsideState, knownAreasForState } from './locationConsistency';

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
