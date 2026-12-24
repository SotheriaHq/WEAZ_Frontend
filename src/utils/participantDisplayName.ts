
export type MessagingParticipantLike = {
  displayName?: string | null;
  isBrand?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
} | null | undefined;

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

export function resolveParticipantDisplayName(
  participant: MessagingParticipantLike,
  fallback = 'Participant',
): string {
  if (!participant) return fallback;

  const canonical = clean(participant.displayName);
  if (canonical) return canonical;
  if (participant.isBrand === true) return 'Brand';

  const fullName = [clean(participant.firstName), clean(participant.lastName)]
    .filter(Boolean)
    .join(' ');

  return fullName || clean(participant.username) || fallback;
}
