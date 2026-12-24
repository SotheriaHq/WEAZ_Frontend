import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRecentSearches, getRecentSearches, storeRecentSearch } from './searchHistory';

beforeEach(()=>{
  localStorage.clear();
  sessionStorage.clear();
});

describe('recent-search session privacy',()=>{
  it('discards unowned legacy local history rather than assigning it to another actor',()=>{
    localStorage.setItem('wiez:search:recent',JSON.stringify([{query:'unknown previous viewer',storedAt:Date.now()}]));
    expect(getRecentSearches('guest')).toEqual([]);
    expect(localStorage.getItem('wiez:search:recent')).toBeNull();
    storeRecentSearch('Only guest','guest');
    expect(getRecentSearches('guest')).toEqual(['only guest']);
    expect(localStorage.length).toBe(0);
    expect(getRecentSearches('actor:A')).toEqual([]);
    storeRecentSearch('Only owner A','actor:A');
    expect(getRecentSearches('actor:A')).toEqual(['only owner a']);
    expect(getRecentSearches('actor:B')).toEqual([]);
    expect(getRecentSearches('guest')).toEqual([]);
  });

  it('does not read or store before auth resolves and clears the tab on logout',()=>{
    storeRecentSearch('Owner A','actor:A');
    expect(getRecentSearches(null)).toEqual([]);
    storeRecentSearch('Unresolved',null);
    expect(getRecentSearches('actor:A')).toEqual(['owner a']);
    clearRecentSearches();
    expect(getRecentSearches('guest')).toEqual([]);
    expect(sessionStorage.getItem('aru:search:recent:session:v2')).toBeNull();
  });

  it('does not renew every older query timestamp when adding another query',()=>{
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      storeRecentSearch('Old query','actor:A');
      vi.setSystemTime(new Date('2026-01-30T00:00:00Z'));
      storeRecentSearch('New query','actor:A');
      vi.setSystemTime(new Date('2026-02-02T00:00:00Z'));
      expect(getRecentSearches('actor:A')).toEqual(['new query']);
    } finally { vi.useRealTimers(); }
  });
});
