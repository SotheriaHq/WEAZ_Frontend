type PublicBrandContact = {
  publicEmail?: string | null;
  contactEmailPublic?: boolean | null;
};

export function resolvePublicBrandContactEmail(
  contact: PublicBrandContact | null | undefined,
  isOwnerView: boolean,
): string | null {
  if (!contact || contact.contactEmailPublic === false ||
      (isOwnerView && contact.contactEmailPublic !== true)) return null;

  const email = typeof contact.publicEmail === 'string' ? contact.publicEmail.trim() : '';
  if (!email || email.toLowerCase() === 'contact@brand.com' ||
      !/^[^\s@<>?#%]+@[^\s@<>?#%]+\.[^\s@<>?#%]+$/.test(email)) return null;
  return email;
}
