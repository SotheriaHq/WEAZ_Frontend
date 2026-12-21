import { isEquivalentSignedUrl } from '@/query/structuralSharing';
import { mediaSessionCacheKey } from '@/utils/mediaUrlCache';
import { getMediaUrlIdentity } from '@/utils/mediaUrlPolicy';

export const MARKET_MEDIA_IDENTITY_LIMIT = 400;

const remembered = new Map<string, string>();

export const marketMediaKey = (fileId: string | null | undefined, url: string): string =>
  `${fileId ?? 'source'}:${getMediaUrlIdentity(url)}`;

export function stableMarketMediaUrl(fileId: string | null | undefined, url: string, now = Date.now()): string {
  if (!url) return url;
  const key = mediaSessionCacheKey(marketMediaKey(fileId, url));
  const previous = remembered.get(key);
  const kept = previous && (previous === url || isEquivalentSignedUrl(previous, url, now)) ? previous : url;
  remembered.delete(key);
  remembered.set(key, kept);
  while (remembered.size > MARKET_MEDIA_IDENTITY_LIMIT) {
    const oldest = remembered.keys().next().value;
    if (oldest === undefined) break;
    remembered.delete(oldest);
  }
  return kept;
}

export function resetMarketMediaIdentity(): void {
  remembered.clear();
}

export const marketMediaIdentitySize = (): number => remembered.size;
