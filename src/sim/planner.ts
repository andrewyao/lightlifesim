import { tr } from '../i18n';
import { sceneLabel } from '../i18n/labels';
import { makeDailyGoals } from './goals';
import { isWeekend } from './life';
import { npcById } from './state';
import { assetScore } from './attributes';
import type { Attr, GameState, PlanPick, SceneId, Slot } from './types';

export interface PlanOption extends PlanPick {
  icon: string;
  desc: string;
  /** attribute hints shown on the card */
  gains: string[];
  risk: 0 | 1 | 2 | 3;
  /** forced picks (school on weekdays) */
  required?: boolean;
  /** skipping school: counts toward suspension */
  skip?: boolean;
  /** pre-picked because it boosts this (one of your weakest) attribute */
  suggestedFor?: Boost;
}

interface Template {
  scene: SceneId;
  icon: string;
  label: string;
  desc: string;
  gains: string[];
  risk: 0 | 1 | 2 | 3;
  slots: Slot[];
  ok?: (s: GameState) => boolean;
}

const T: Template[] = [
  { scene: 'library', icon: '📚', label: tr("Study at the library"), desc: tr("Quiet tables, study groups, books on money."), gains: [tr("🧠 Int")], risk: 0, slots: ['morning', 'afternoon', 'evening'] },
  { scene: 'gym', icon: '🏋️', label: tr("Hit the gym"), desc: tr("Weights, treadmills and pickup basketball."), gains: [tr("💪 Phys"), tr("✨ App")], risk: 0, slots: ['morning', 'afternoon', 'evening'] },
  { scene: 'church', icon: '⛪', label: tr('Go to church'), desc: tr('Service, community meals, the kids’ program and seniors to visit.'), gains: [tr('💛 EQ'), tr('👥 Social')], risk: 0, slots: ['morning', 'afternoon'], ok: (s) => isWeekend(s) },
  { scene: 'park', icon: '🌳', label: tr("Go to the park"), desc: tr("Jog, volunteer, feed ducks, meet people."), gains: [tr("💪 Phys"), tr("💛 EQ")], risk: 0, slots: ['morning', 'afternoon'] },
  { scene: 'mall', icon: '🛍️', label: tr("Hang out at the mall"), desc: tr("New clothes, haircuts, food court."), gains: [tr("✨ App"), '−$'], risk: 1, slots: ['afternoon', 'evening'] },
  { scene: 'work', icon: '☕', label: tr("Work a café shift"), desc: tr("Earn money and learn to deal with people."), gains: ['💰 $', tr("💛 EQ")], risk: 0, slots: ['morning', 'afternoon', 'evening'], ok: (s) => s.player.age >= 15 && s.stage !== 'retired' },
  { scene: 'home', icon: '🏠', label: tr("Stay home"), desc: tr("Rest, eat, shower, homework or games."), gains: [tr("⚡ Energy")], risk: 0, slots: ['morning', 'afternoon', 'evening', 'night'] },
  { scene: 'pub', icon: '🍻', label: tr("Night out at a bar"), desc: tr("Drinks, darts and strangers."), gains: [tr("🎉 Fun"), tr("👥 Social")], risk: 3, slots: ['night'], ok: (s) => s.player.age >= 18 },
];

const SCHOOL: PlanOption = { scene: 'school', slot: 'morning', icon: '🏫', label: tr("School"), desc: tr("Classes, tests, lockers, drama."), gains: [tr("🧠 Int"), tr("👥 Social")], risk: 1, required: true };

/** Slots available today, in order. */
export function slotsToday(s: GameState): Slot[] {
  return isWeekend(s) ? ['morning', 'afternoon', 'evening', 'night'] : ['morning', 'afternoon', 'evening'];
}

export function optionsFor(s: GameState, slot: Slot): PlanOption[] {
  const inSchool = s.stage === 'teen' || (s.stage === 'young' && s.education !== 'highschool');
  if (slot === 'morning' && inSchool && !isWeekend(s)) {
    const label = s.stage === 'young' ? tr('Classes') : tr('School');
    return [{ ...SCHOOL, label }, { scene: 'park', slot, icon: '🙈', label: tr("Skip and go to the park"), desc: tr("Freedom! …and an unexcused absence."), gains: [tr("🎉 Fun"), '−🧠'], risk: 2, skip: true }];
  }
  if (slot === 'morning' && s.stage === 'adult' && !isWeekend(s)) {
    return [{ scene: 'work', slot, icon: '💼', label: tr("Go to work"), desc: tr("Your career. Show up, grow, ask for more."), gains: ['💰 $', tr("💛 EQ")], risk: 0, required: true }];
  }
  const out: PlanOption[] = T.filter((t) => t.slots.includes(slot) && (!t.ok || t.ok(s))).map((t) => ({ ...t, slot }));

  for (const inv of s.invitations) {
    const npc = npcById(s, inv.npc);
    if (!npc) continue;
    if (inv.scene === 'party' && (slot === 'evening' || slot === 'night') && isWeekend(s)) {
      out.unshift({ scene: 'party', slot, withNpc: npc.id, icon: '🎉', label: tr("{name}'s party", { name: npc.name }), desc: tr("{name} says \"everyone\" is coming. Parents are out of town.", { name: npc.name }), gains: [tr("🎉 Fun"), tr("👥 Social")], risk: 3 });
    } else if (inv.scene !== 'party' && slot !== 'night') {
      out.unshift({ scene: inv.scene, slot, withNpc: npc.id, icon: '🤝', label: tr("Hang out with {name}", { name: npc.name }), desc: tr("{name} invited you to the {scene}.", { name: npc.name, scene: sceneLabel(inv.scene) }), gains: [tr("👥 Social"), tr("💛 EQ")], risk: 0 });
    }
  }
  if (slot === 'night' && isWeekend(s) && s.player.age < 18 && s.player.age >= 16 && !out.some((o) => o.scene === 'pub')) {
    const older = s.npcs.find((n) => n.vibe === 'troubled' && n.friendship >= 15);
    if (older) out.unshift({ scene: 'pub', slot, withNpc: older.id, icon: '🪪', label: tr("Bar with {name} (fake ID)", { name: older.name }), desc: tr("{name} knows a bar that \"never checks\".", { name: older.name }), gains: [tr("🎉 Fun")], risk: 3 });
  }
  if ((slot === 'evening' || slot === 'night') && isWeekend(s) && s.stage !== 'retired' && !out.some((o) => o.scene === 'party') && s.day % 6 === 0) {
    const host = s.npcs.find((n) => n.vibe === 'party')!;
    out.unshift({ scene: 'party', slot, withNpc: host.id, icon: '🎉', label: tr("{name}'s party", { name: host.name }), desc: tr("Big house party tonight. Everyone is talking about it."), gains: [tr("🎉 Fun"), tr("👥 Social")], risk: 3 });
  }
  return dedupe(out);
}

function dedupe(xs: PlanOption[]): PlanOption[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = `${x.scene}|${x.withNpc ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function commitPlan(s: GameState, picks: PlanOption[]) {
  s.plan = picks.map(({ scene, slot, label, withNpc }) => ({ scene, slot, label, withNpc }));
  s.pickIndex = 0;
  // Invitations wait for a day that has a matching slot; the ones you accepted are used up.
  s.invitations = s.invitations.filter((inv) => !picks.some((p) => p.withNpc === inv.npc)).slice(-4);
  s.dailyGoals = makeDailyGoals(s);
  if (picks.some((p) => p.skip)) {
    const skips = (s.firedEventsEver.skipSchool = (s.firedEventsEver.skipSchool ?? 0) + 1);
    s.gpa = Math.max(0, s.gpa - 0.15);
    if (skips >= 3 && !s.flags.includes('suspended')) s.flags.push('suspended');
  }
}

export type Boost = Attr | 'assets';

/** What each place mainly grows, used to pre-pick a plan that shores up your weakest area. */
export const SCENE_BOOST: Partial<Record<SceneId, Boost>> = { library: 'intelligence', gym: 'physical', church: 'eq', park: 'eq', mall: 'appearance', work: 'assets' };

/** Your attributes from weakest to strongest (assets as a 0..100 score). */
export function weakestFirst(s: GameState): Boost[] {
  const vals: [Boost, number][] = [
    ['physical', s.player.attrs.physical],
    ['appearance', s.player.attrs.appearance],
    ['intelligence', s.player.attrs.intelligence],
    ['eq', s.player.attrs.eq],
    ['assets', assetScore(s)],
  ];
  return vals.sort((a, b) => a[1] - b[1]).map(([k]) => k);
}

/** Slots the player always chooses themselves: that's where unfamiliar places and the tough lessons are. */
export const PLAYER_CHOICE_SLOTS: Slot[] = ['evening', 'night'];

/**
 * Default picks for the day: forced slots keep their forced option; morning and afternoon get the place
 * that boosts your weakest attribute not already covered today. Evening and night are left for the player.
 * Risky places are never pre-picked.
 */
export function suggestPicks(s: GameState, slots: Slot[]): Map<Slot, PlanOption> {
  const out = new Map<Slot, PlanOption>();
  const order = weakestFirst(s);
  const used = new Set<Boost>();
  for (const slot of slots) {
    const opts = optionsFor(s, slot);
    const forced = opts.find((o) => o.required) ?? (opts.length === 1 ? opts[0] : undefined);
    if (forced) {
      out.set(slot, forced);
      const b = SCENE_BOOST[forced.scene];
      if (b) used.add(b);
      continue;
    }
    if (PLAYER_CHOICE_SLOTS.includes(slot)) continue;
    const safe = opts.filter((o) => o.risk < 2 && !o.withNpc);
    let pick: PlanOption | undefined;
    for (const want of order) {
      if (used.has(want)) continue;
      pick = safe.find((o) => SCENE_BOOST[o.scene] === want);
      if (pick) {
        used.add(want);
        break;
      }
    }
    pick ??= safe.find((o) => o.scene === 'home') ?? safe[0] ?? opts[0];
    if (pick) out.set(slot, { ...pick, suggestedFor: SCENE_BOOST[pick.scene] });
  }
  return out;
}
