export type CatalogTaskBucket = 'DRAFT' | 'IN_REVIEW' | 'FAILED';

export function resolveCatalogTaskBucket(task: { status: string; action: 'draft' | 'publish' }): CatalogTaskBucket | null {
  if (task.status === 'failed') return 'FAILED';
  if (!['running', 'complete', 'publishing', 'settling'].includes(task.status)) return null;
  return task.action === 'draft' ? 'DRAFT' : 'IN_REVIEW';
}

export function collectionListChanged<
  T extends { id: string; coverFileId?: string | null; itemCount?: number; title?: string; draftReason?: string | null },
>(current: readonly T[], next: readonly T[]): boolean {
  if (current.length !== next.length) return true;
  return current.some((entry, index) => {
    const other = next[index];
    return (
      entry.id !== other?.id ||
      entry.coverFileId !== other?.coverFileId ||
      entry.itemCount !== other?.itemCount ||
      entry.title !== other?.title ||
      entry.draftReason !== other?.draftReason
    );
  });
}

export function latestCatalogTasks<T extends { id: string; designId?: string | null; updatedAt: number }>(tasks: readonly T[]): T[] {
  const latest = new Map<string, T>();
  for (const task of tasks) {
    const key = task.designId ?? `task:${task.id}`;
    const previous = latest.get(key);
    if (!previous || task.updatedAt > previous.updatedAt) latest.set(key, task);
  }
  return Array.from(latest.values());
}

export function countCatalogTaskBucket(
  serverItems: readonly { id: string }[],
  tasks: readonly { id: string; designId?: string | null; updatedAt: number; status: string; action: 'draft' | 'publish' }[],
  bucket: CatalogTaskBucket,
): number {
  const latest = latestCatalogTasks(tasks);
  const ids = new Set(filterCatalogServerItems(serverItems, latest, bucket).map((item) => item.id));
  for (const task of latest) {
    if (resolveCatalogTaskBucket(task) === bucket) ids.add(task.designId ?? `task:${task.id}`);
  }
  return ids.size;
}

export function filterCatalogServerItems<T extends { id: string }>(
  items: readonly T[],
  tasks: readonly { id: string; designId?: string | null; updatedAt: number; status: string; action: 'draft' | 'publish' }[],
  bucket: CatalogTaskBucket,
): T[] {
  const byDesign = new Map(latestCatalogTasks(tasks).filter((task) => task.designId).map((task) => [task.designId!, task]));
  return items.filter((item) => {
    const local = byDesign.get(item.id);
    return !local || resolveCatalogTaskBucket(local) === bucket;
  });
}

type CatalogLocalIdentity = {
  taskId?: string | null;
  designId?: string | null;
  legacyCollectionId?: string | null;
  collectionId?: string | null;
};

type CatalogTrackedIdentity = CatalogLocalIdentity & { id: string };

export function catalogTaskAliases(key: string, local: CatalogLocalIdentity, tracked?: CatalogTrackedIdentity): string[] {
  return Array.from(new Set([
    key, local.taskId, local.designId, local.legacyCollectionId, local.collectionId,
    tracked?.id, tracked?.taskId, tracked?.designId, tracked?.legacyCollectionId, tracked?.collectionId,
  ].filter((value): value is string => typeof value === 'string' && value.length > 0)));
}

export function filterCatalogTaskPlaceholders<T extends CatalogLocalIdentity & { startedAt: number }>(
  entries: ReadonlyArray<[string, T]>,
  serverIds: ReadonlySet<string>,
  trackedTasks: ReadonlyMap<string, CatalogTrackedIdentity>,
): Array<[string, T]> {
  const groups: Array<{ aliases: Set<string>; representative: [string, T] }> = [];
  for (const [key, state] of [...entries].sort((a,b) => b[1].startedAt - a[1].startedAt)) {
    const aliases = new Set(catalogTaskAliases(key, state, trackedTasks.get(state.taskId ?? key) ?? trackedTasks.get(key)));
    const matches = groups.filter(group => [...aliases].some(alias => group.aliases.has(alias)));
    if (!matches.length) {
      groups.push({ aliases, representative: [key, state] });
      continue;
    }
    const first = matches[0];
    aliases.forEach(alias => first.aliases.add(alias));
    for (const group of matches.slice(1)) {
      group.aliases.forEach(alias => first.aliases.add(alias));
      groups.splice(groups.indexOf(group), 1);
    }
  }
  return groups
    .filter(group => ![...group.aliases].some(alias => serverIds.has(alias)))
    .map(group => group.representative);
}
