export function normalizeProductHashtag(raw: string): string {
  const tag = raw.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  return tag.length >= 2 ? tag : '';
}

export function normalizeProductHashtags(values: string[], limit: number): string[] {
  return Array.from(new Set(values.map(normalizeProductHashtag).filter(Boolean))).slice(0, limit);
}

export function updateProductHashtags(values: string[], tag: string, toggle: boolean, limit: number): string[] {
  const tags = normalizeProductHashtags(values, limit);
  if (tags.includes(tag)) return toggle ? tags.filter((item) => item !== tag) : tags;
  return tags.length >= limit ? tags : [...tags, tag];
}
