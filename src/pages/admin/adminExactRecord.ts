export type AdminRecordSelection<T extends { id: string }> = {
  actorId: string;
  origin: 'link' | 'manual';
  record: T;
};

export function isAdminRecordId(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
}

export function visibleAdminRecord<T extends { id: string }>(
  selection: AdminRecordSelection<T> | null, actorId: string | null, canRead: boolean, linkedId: string | null,
): T | null {
  if (!canRead || !actorId || selection?.actorId !== actorId) return null;
  if (linkedId === null) return selection.origin === 'manual' ? selection.record : null;
  return isAdminRecordId(linkedId) && selection.origin === 'link' && selection.record.id === linkedId ? selection.record : null;
}

