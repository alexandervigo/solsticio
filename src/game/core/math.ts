export function normalizeAngle(a: number): number {
  if (!Number.isFinite(a)) return 0;
  const twoPi = Math.PI * 2;
  let out = ((a + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (out === -Math.PI && a > 0) out = Math.PI;
  return out;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
