export function resolveMetadataSwipe(dx: number, dy: number): boolean | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  return Math.abs(dy) >= 24 && Math.abs(dy) > Math.abs(dx) ? dy < 0 : null;
}
