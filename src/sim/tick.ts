import type { ActionDef } from './actions';
import { applyAttrs, applyNeeds, clamp, effectiveness } from './attributes';
import type { GameState, Needs } from './types';

const DECAY_PER_MIN: Needs = { energy: 0.07, hunger: 0.13, fun: 0.07, social: 0.05, hygiene: 0.05 };

/** Passive time: needs drain, impairment wears off slowly. */
export function tickNeeds(s: GameState, minutes: number) {
  const d: Partial<Needs> = {};
  for (const k of Object.keys(DECAY_PER_MIN) as (keyof Needs)[]) d[k] = -DECAY_PER_MIN[k] * minutes;
  applyNeeds(s, d);
  s.impairment = clamp(s.impairment - 0.08 * minutes);
  s.peakImpairment = Math.max(s.peakImpairment, s.impairment);
  s.clock += minutes;
}

/** Apply `fraction` (0..1) of an action's total effects. Positive attribute gains scale with mood. */
export function applyActionSlice(s: GameState, a: ActionDef, fraction: number) {
  if (a.needs) {
    const d: Partial<Needs> = {};
    for (const [k, v] of Object.entries(a.needs)) d[k as keyof Needs] = (v ?? 0) * fraction;
    applyNeeds(s, d);
  }
  if (a.attrs) {
    const eff = effectiveness(s);
    const d: Record<string, number> = {};
    for (const [k, v] of Object.entries(a.attrs)) d[k] = (v ?? 0) * fraction * ((v ?? 0) > 0 ? eff : 1);
    applyAttrs(s, d);
  }
  if (a.impairment) {
    s.impairment = clamp(s.impairment + a.impairment * fraction);
    s.peakImpairment = Math.max(s.peakImpairment, s.impairment);
  }
  if (a.id === 'shift' && (s.stage === 'teen' || s.stage === 'young')) s.money += s.wage * (a.minutes / 60) * fraction;
}

/** One-shot costs paid when the action starts. */
export function payForAction(s: GameState, a: ActionDef): boolean {
  if (!a.money || a.money >= 0) return true;
  if (s.money < -a.money) return false;
  s.money += a.money;
  return true;
}
