export function normalizeProductHashtag(raw: string): string {
  const tag = raw.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  return tag.length >= 2 ? tag : '';
}

export function normalizeProductHashtags(values: string[], limit: number): string[] {
  return Array.from(new Set(values.map(normalizeProductHashtag).filter(Boolean))).slice(0, limit);
}
