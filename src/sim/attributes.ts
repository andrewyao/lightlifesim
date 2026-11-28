import { ATTRS, NEEDS, type Attr, type Attributes, type GameState, type Needs } from './types';

export const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

export function netWorth(s: GameState): number {
  const h = s.holdings;
  return s.money + h.savings + h.index + h.crypto + h.house + h.car - h.debt;
}

/** Assets as a 0..100 score on a log scale: $0 -> 0, ~$1M -> 100. */
export function assetScore(s: GameState): number {
  const nw = netWorth(s);
  if (nw <= 0) return 0;
  return clamp((Math.log10(nw + 1) / 6) * 100);
}

/** 0..1, average of needs; low needs make everything worse. */
export function mood(n: Needs): number {
  return NEEDS.reduce((a, k) => a + n[k], 0) / (NEEDS.length * 100);
}

/** Multiplier on attribute gains from activities. */
export function effectiveness(s: GameState): number {
  const m = mood(s.needs);
  const hang = s.flags.includes('hungover') ? 0.75 : 1;
  const debt = s.sleepDebt > 4 ? 0.7 : 1;
  const impaired = 1 - s.impairment / 200;
  return (0.5 + m * 0.75) * hang * debt * impaired;
}

export function applyAttrs(s: GameState, d: Partial<Attributes>, scale = 1) {
  for (const k of ATTRS) {
    const v = d[k];
    if (v === undefined) continue;
    const gain = v > 0 ? v * scale * diminishing(s.player.attrs[k]) : v;
    s.player.attrs[k] = clamp(s.player.attrs[k] + gain);
  }
}

/** Gains slow down near the top so maxing one stat costs more than balancing. */
function diminishing(current: number) {
  return 1.25 - current / 100;
}

export function applyNeeds(s: GameState, d: Partial<Needs>) {
  for (const k of NEEDS) {
    const v = d[k];
    if (v !== undefined) s.needs[k] = clamp(s.needs[k] + v);
  }
}

/** Probability of passing a check against an attribute. Impairment and low mood hurt. */
export function checkChance(s: GameState, attr: Attr, difficulty: number): number {
  const a = s.player.attrs[attr] - s.impairment * 0.6 + (mood(s.needs) - 0.5) * 20;
  return 1 / (1 + Math.exp(-(a - difficulty) / 10));
}

/** "Higher EQ means less failure": shaves odds of bad outcomes. */
export function failureOdds(s: GameState, base: number): number {
  const eqShield = (s.player.attrs.eq - 40) / 200;
  return clamp(base - eqShield + s.impairment / 250, 0.01, 0.99);
}

export function health(s: GameState): number {
  const a = s.player.attrs;
  let h = a.physical * 0.65 + a.appearance * 0.15 + mood(s.needs) * 20;
  if (s.flags.includes('addicted')) h -= 20;
  if (s.flags.includes('vapes')) h -= 6;
  if (s.flags.includes('injured')) h -= 8;
  return clamp(h);
}

/** Expected lifespan in years from health. */
export function lifespan(s: GameState): number {
  return 62 + health(s) * 0.33;
}

export function attractiveness(p: { attrs: Attributes }): number {
  return p.attrs.appearance * 0.55 + p.attrs.physical * 0.25 + p.attrs.eq * 0.2;
}

export function legacyScore(s: GameState): number {
  const a = s.player.attrs;
  const vals = [a.physical, a.appearance, a.intelligence, a.eq, assetScore(s)];
  const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
  const balance = Math.min(...vals) / Math.max(1, Math.max(...vals));
  const friends = s.npcs.filter((n) => n.friendship >= 30).length;
  return Math.round(avg * 6 + balance * 150 + friends * 15 + s.lessons.length * 8 + s.player.age * 2 + s.lifeGoalsDone.length * 40 + s.stars * 3);
}
