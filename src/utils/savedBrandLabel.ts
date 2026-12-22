type SavedAuthor = {
  isBrand?: boolean;
  brandFullName?: string;
  firstName: string;
  lastName: string;
  username: string;
};

export function resolveSavedBrandLabel(author: SavedAuthor): string {
  if (author.brandFullName) return author.brandFullName;
  if (author.isBrand !== false) return 'Unknown';
  return [author.firstName, author.lastName].filter(Boolean).join(' ') || author.username || 'Unknown';
}
