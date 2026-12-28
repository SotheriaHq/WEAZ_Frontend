/** Plain words for a fitting share the server refused. */
export function shareFittingsError(error: unknown): string {
  const response = (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  const message = String(response?.data?.message ?? '');
  if (response?.status === 404 && /target user/i.test(message)) return "We can't find that person. Check the username or email.";
  if (response?.status === 400 && /profile owner|yourself/i.test(message)) return "You can't share with yourself.";
  if (response?.status === 429) return 'Too many tries. Wait a moment, then try again.';
  return "We couldn't share your fittings. Please try again.";
}
