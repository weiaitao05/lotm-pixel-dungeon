/** 确定性随机：同样的种子必须给出同样的地牢与同样的战斗。 */
export type Rng = { s: number };

export function makeRng(seed: number): Rng {
  return { s: seed >>> 0 };
}

/** mulberry32 */
export function next(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function int(r: Rng, min: number, max: number): number {
  return min + Math.floor(next(r) * (max - min + 1));
}

export function pick<T>(r: Rng, arr: readonly T[]): T {
  return arr[Math.floor(next(r) * arr.length)];
}

export function chance(r: Rng, p: number): boolean {
  return next(r) < p;
}

export function shuffle<T>(r: Rng, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next(r) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
