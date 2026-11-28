import { makeDailyGoals } from './goals';
import { isWeekend } from './life';
import { npcById } from './state';
import type { GameState, PlanPick, SceneId, Slot } from './types';

export interface PlanOption extends PlanPick {
  icon: string;
  desc: string;
  /** attribute hints shown on the card */
  gains: string[];
  risk: 0 | 1 | 2 | 3;
  /** forced picks (school on weekdays) */
  required?: boolean;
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
  { scene: 'library', icon: '📚', label: 'Study at the library', desc: 'Quiet tables, study groups, books on money.', gains: ['🧠 Int'], risk: 0, slots: ['morning', 'afternoon', 'evening'] },
  { scene: 'gym', icon: '🏋️', label: 'Hit the gym', desc: 'Weights, treadmills and pickup basketball.', gains: ['💪 Phys', '✨ App'], risk: 0, slots: ['morning', 'afternoon', 'evening'] },
  { scene: 'park', icon: '🌳', label: 'Go to the park', desc: 'Jog, volunteer, feed ducks, meet people.', gains: ['💪 Phys', '💛 EQ'], risk: 0, slots: ['morning', 'afternoon'] },
  { scene: 'mall', icon: '🛍️', label: 'Hang out at the mall', desc: 'New clothes, haircuts, food court.', gains: ['✨ App', '−$'], risk: 1, slots: ['afternoon', 'evening'] },
  { scene: 'work', icon: '☕', label: 'Work a café shift', desc: 'Earn money and learn to deal with people.', gains: ['💰 $', '💛 EQ'], risk: 0, slots: ['morning', 'afternoon', 'evening'], ok: (s) => s.player.age >= 15 && s.stage !== 'retired' },
  { scene: 'home', icon: '🏠', label: 'Stay home', desc: 'Rest, eat, shower, homework or games.', gains: ['⚡ Energy'], risk: 0, slots: ['morning', 'afternoon', 'evening', 'night'] },
  { scene: 'pub', icon: '🍻', label: 'Night out at a bar', desc: 'Drinks, darts and strangers.', gains: ['🎉 Fun', '👥 Social'], risk: 3, slots: ['night'], ok: (s) => s.player.age >= 18 },
];

const SCHOOL: PlanOption = { scene: 'school', slot: 'morning', icon: '🏫', label: 'School', desc: 'Classes, tests, lockers, drama.', gains: ['🧠 Int', '👥 Social'], risk: 1, required: true };

/** Slots available today, in order. */
export function slotsToday(s: GameState): Slot[] {
  return isWeekend(s) ? ['morning', 'afternoon', 'evening', 'night'] : ['morning', 'afternoon', 'evening'];
}

export function optionsFor(s: GameState, slot: Slot): PlanOption[] {
  const inSchool = s.stage === 'teen' || (s.stage === 'young' && s.education !== 'highschool');
  if (slot === 'morning' && inSchool && !isWeekend(s)) {
    const label = s.stage === 'young' ? 'Classes' : 'School';
    return [{ ...SCHOOL, label }, { scene: 'park', slot, icon: '🙈', label: 'Skip and go to the park', desc: 'Freedom! …and an unexcused absence.', gains: ['🎉 Fun', '−🧠'], risk: 2 }];
  }
  if (slot === 'morning' && s.stage === 'adult' && !isWeekend(s)) {
    return [{ scene: 'work', slot, icon: '💼', label: 'Go to work', desc: 'Your career. Show up, grow, ask for more.', gains: ['💰 $', '💛 EQ'], risk: 0, required: true }];
  }
  const out: PlanOption[] = T.filter((t) => t.slots.includes(slot) && (!t.ok || t.ok(s))).map((t) => ({ ...t, slot }));

  for (const inv of s.invitations) {
    const npc = npcById(s, inv.npc);
    if (!npc) continue;
    if (inv.scene === 'party' && (slot === 'evening' || slot === 'night') && isWeekend(s)) {
      out.unshift({ scene: 'party', slot, withNpc: npc.id, icon: '🎉', label: `${npc.name}'s party`, desc: `${npc.name} says "everyone" is coming. Parents are out of town.`, gains: ['🎉 Fun', '👥 Social'], risk: 3 });
    } else if (inv.scene !== 'party' && slot !== 'night') {
      out.unshift({ scene: inv.scene, slot, withNpc: npc.id, icon: '🤝', label: `Hang out with ${npc.name}`, desc: `${npc.name} invited you to the ${inv.scene}.`, gains: ['👥 Social', '💛 EQ'], risk: 0 });
    }
  }
  if (slot === 'night' && isWeekend(s) && s.player.age < 18 && s.player.age >= 16 && !out.some((o) => o.scene === 'pub')) {
    const older = s.npcs.find((n) => n.vibe === 'troubled' && n.friendship >= 15);
    if (older) out.unshift({ scene: 'pub', slot, withNpc: older.id, icon: '🪪', label: `Bar with ${older.name} (fake ID)`, desc: `${older.name} knows a bar that "never checks".`, gains: ['🎉 Fun'], risk: 3 });
  }
  if ((slot === 'evening' || slot === 'night') && isWeekend(s) && s.stage !== 'retired' && !out.some((o) => o.scene === 'party') && s.day % 6 === 0) {
    const host = s.npcs.find((n) => n.vibe === 'party')!;
    out.unshift({ scene: 'party', slot, withNpc: host.id, icon: '🎉', label: `${host.name}'s party`, desc: 'Big house party tonight. Everyone is talking about it.', gains: ['🎉 Fun', '👥 Social'], risk: 3 });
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
  if (picks.some((p) => p.slot === 'morning' && p.label.startsWith('Skip'))) {
    const skips = (s.firedEventsEver.skipSchool = (s.firedEventsEver.skipSchool ?? 0) + 1);
    s.gpa = Math.max(0, s.gpa - 0.15);
    if (skips >= 3 && !s.flags.includes('suspended')) s.flags.push('suspended');
  }
}
