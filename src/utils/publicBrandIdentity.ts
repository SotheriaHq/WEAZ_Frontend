type RecordLike = Record<string, unknown>;
const record = (v: unknown): RecordLike => v !== null && typeof v === 'object' ? v as RecordLike : {};
const text = (v: unknown): string | null => typeof v === 'string' && v.trim() ? v.trim() : null;

export function publicBrandIdentity(value: unknown, fallback?: unknown) {
  const source = record(value), alternate = record(fallback), brand = record(source.brand);
  const name = text(brand.brandName) ?? text(brand.name) ?? text(source.brandFullName) ??
    text(source.brandName) ?? (source.isBrand === true ? text(source.displayName) : null) ?? text(alternate.brandName) ?? 'Brand';
  const logo = text(brand.logo) ?? text(source.brandLogo) ?? text(alternate.brandLogo);
  const logoId = text(brand.logoFileId) ?? text(source.brandLogoFileId) ?? text(alternate.brandLogoFileId);
  return { name, logo, logoId: logo ? logoId : null, username: 'username' in source ? text(source.username) : text(alternate.username) };
}
export function publicAuthorPresentation(value: unknown) {
  const source = record(value);
  const hasBrand = source.isBrand === true || Boolean(text(source.brandFullName) || text(source.brandName));
  if (hasBrand) {
    const brand = publicBrandIdentity(source);
    return { name: brand.name, avatar: brand.logo };
  }
  if (source.isBrand !== false) return { name: 'User', avatar: null };
  const name = text(source.displayName) ?? text(source.username) ??
    text([text(source.firstName), text(source.lastName)].filter(Boolean).join(' ')) ?? 'User';
  return { name, avatar: text(source.profileImage) };
}
