export function createRunwayWheelGesture() {
  let previous = -Infinity;
  let total = 0;
  let consumed = false;
  return {
    add(delta: number, mode: number, now: number, height: number): -1|0|1 {
      if (!Number.isFinite(delta) || !Number.isFinite(now) || delta === 0) return 0;
      if (now - previous > 180) {total=0;consumed=false;}
      previous = now;
      if (consumed) return 0;
      const pixels = delta * (mode === 1 ? 16 : mode === 2 ? Math.max(1,height) : 1);
      if (total && Math.sign(total) !== Math.sign(pixels)) total=0;
      total += pixels;
      if (Math.abs(total) < 42) return 0;
      consumed = true;
      return total > 0 ? 1 : -1;
    },
  };
}

export function runwaySwipeDirection(dx:number,dy:number): -1|0|1 {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dy) < 48 || Math.abs(dy) <= Math.abs(dx)*1.5) return 0;
  return dy < 0 ? 1 : -1;
}
