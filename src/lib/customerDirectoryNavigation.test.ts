import { describe, expect, it } from 'vitest';
import { customerDirectoryReturnPath, readCustomerDirectoryCriteria, resolveCustomerDirectoryReturn, withCustomerPage, withCustomerSearch } from './customerDirectoryNavigation';

describe('studio customer directory criteria', () => {
  it('keeps other tab state, resets pagination on search, and preserves exact criteria for Back', () => {
    const original = new URLSearchParams('tab=customers&customerSearch=old&customerPage=3&orderTab=custom');
    const filtered = withCustomerSearch(original, 'Maya R.');
    expect(filtered.get('orderTab')).toBe('custom');
    expect(readCustomerDirectoryCriteria(filtered)).toEqual({search:'Maya R.',page:1});
    const second = withCustomerPage(filtered,2);
    const path = customerDirectoryReturnPath(second);
    expect(path).toBe('/studio?tab=customers&customerSearch=Maya+R.&customerPage=2');
    expect(resolveCustomerDirectoryReturn({customerDirectoryReturnTo:path})).toBe(path);
    expect(readCustomerDirectoryCriteria(withCustomerSearch(second,''))).toEqual({search:'',page:1});
  });
  it('rejects unsafe destinations and bounds backend request parameters', () => {
    expect(resolveCustomerDirectoryReturn({customerDirectoryReturnTo:'https://other.example/studio?tab=customers'})).toBeNull();
    expect(resolveCustomerDirectoryReturn({customerDirectoryReturnTo:'/studio?tab=orders'})).toBeNull();
    expect(resolveCustomerDirectoryReturn({customerDirectoryReturnTo:'/studio?tab=customers&customerPage=99999&return=https://other.example'})).toBe('/studio?tab=customers');
    expect(readCustomerDirectoryCriteria(new URLSearchParams({customerSearch:'x'.repeat(200),customerPage:'-3'}))).toEqual({search:'x'.repeat(100),page:1});
  });
});
