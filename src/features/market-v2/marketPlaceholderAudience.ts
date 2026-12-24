import type { QueryKey } from '@tanstack/react-query';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function isSameMarketPlaceholderAudience(current: QueryKey, previous: QueryKey | undefined): boolean {
  if (!previous || current[0] !== 'market' || previous[0] !== 'market' || current[1] !== previous[1]) return false;
  const section = current[1] === 'v2Section' || current[1] === 'v2SectionFacets';
  if (!section && current[1] !== 'v2Page' && current[1] !== 'v2Catalog') return false;
  const length = section ? 4 : 3;
  if (current.length !== length || previous.length !== length || (section && current[2] !== previous[2])) return false;
  const next = current[length - 1];
  const prior = previous[length - 1];
  if (!isRecord(next) || !isRecord(prior)) return false;
  if (typeof next.viewer !== 'string' || !next.viewer || next.viewer !== prior.viewer) return false;
  const nextAnonymous = next.anonymous ?? null;
  const priorAnonymous = prior.anonymous ?? null;
  return (nextAnonymous === null || typeof nextAnonymous === 'string') && nextAnonymous === priorAnonymous;
}
