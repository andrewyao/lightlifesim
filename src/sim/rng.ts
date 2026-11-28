import type { GameState } from './types';

/** mulberry32 over state.seed, so a save resumes the same random stream. */
export function rng(s: GameState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pick<T>(s: GameState, xs: readonly T[]): T {
  return xs[Math.floor(rng(s) * xs.length)];
}

export function weighted<T>(s: GameState, xs: readonly T[], w: (x: T) => number): T | undefined {
  const total = xs.reduce((a, x) => a + Math.max(0, w(x)), 0);
  if (total <= 0) return undefined;
  let r = rng(s) * total;
  for (const x of xs) {
    r -= Math.max(0, w(x));
    if (r <= 0) return x;
  }
  return xs[xs.length - 1];
}
