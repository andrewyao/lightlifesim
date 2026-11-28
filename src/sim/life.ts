import { tr } from '../i18n';
import { applyAttrs, clamp, lifespan, mood, netWorth } from './attributes';
import { rng } from './rng';
import type { GameState, LogEntry, Slot, Stage } from './types';

/** Game-years that pass per played day. High school is played densely, later life is compressed. */
export const YEARS_PER_DAY: Record<Stage, number> = { teen: 1 / 12, young: 1 / 6, adult: 2, retired: 4 };

export const SLOT_START: Record<Slot, number> = { morning: 8 * 60, afternoon: 13 * 60, evening: 18 * 60, night: 22 * 60 };
export const SCENE_MINUTES = 180;

export function stageFor(age: number, s: GameState): Stage {
  if (age >= 65) return 'retired';
  if (age >= 22 || (age >= 18 && s.education !== 'none' && s.stage !== 'teen' && s.stage !== 'young')) return 'adult';
  if (age >= 18) return 'young';
  return 'teen';
}

export function isWeekend(s: GameState): boolean {
  return s.stage === 'teen' || s.stage === 'young' ? s.day % 3 === 0 : s.day % 2 === 0;
}

export function log(s: GameState, text: string, tone: LogEntry['tone'] = 'neutral') {
  s.log.push({ age: Math.floor(s.player.age * 10) / 10, text, tone });
  s.report.lines.push(text);
}

export function unlock(s: GameState, lessonId: string | undefined) {
  if (!lessonId || s.lessons.includes(lessonId)) return false;
  s.lessons.push(lessonId);
  s.report.lessons.push(lessonId);
  return true;
}

export interface Job {
  id: string;
  title: string;
  salary: number;
  needs: (s: GameState) => boolean;
}

export const JOBS: Job[] = [
  { id: 'barista', title: tr("Café barista"), salary: 26000, needs: () => true },
  { id: 'retail', title: tr("Retail associate"), salary: 29000, needs: (s) => s.player.attrs.eq >= 30 },
  { id: 'electrician', title: tr("Electrician"), salary: 62000, needs: (s) => s.education === 'trade' },
  { id: 'nurse', title: tr("Nurse"), salary: 75000, needs: (s) => s.education === 'college' && s.player.attrs.eq >= 50 },
  { id: 'analyst', title: tr("Business analyst"), salary: 78000, needs: (s) => s.education === 'college' },
  { id: 'engineer', title: tr("Software engineer"), salary: 115000, needs: (s) => s.education === 'college' && s.player.attrs.intelligence >= 70 },
  { id: 'manager', title: tr("Team manager"), salary: 130000, needs: (s) => s.education !== 'none' && s.player.attrs.eq >= 65 && s.player.attrs.intelligence >= 55 },
];

/** Best job you qualify for; appearance and EQ help in interviews, records and addiction hurt. */
export function bestJob(s: GameState): Job {
  const penalty = (s.flags.includes('record') ? 0.75 : 1) * (s.flags.includes('addicted') ? 0.7 : 1);
  const interview = 0.9 + (s.player.attrs.appearance + s.player.attrs.eq) / 1000;
  const options = JOBS.filter((j) => j.needs(s));
  const job = options.reduce((a, b) => (b.salary > a.salary ? b : a), JOBS[0]);
  s.salary = Math.round(job.salary * penalty * interview);
  return job;
}

const LIVING_COST: Record<Stage, number> = { teen: 0, young: 14000, adult: 32000, retired: 28000 };
const BASE_DECAY = { physical: 1.4, appearance: 2.2, intelligence: 1.2, eq: 0.6 };

/** Bulk-apply time: investments compound, salary arrives, bills are paid, the body ages. */
export function advanceYears(s: GameState, years: number) {
  const h = s.holdings;
  const before = netWorth(s);
  h.savings *= Math.pow(1.03, years);
  const market = 0.07 + (rng(s) - 0.5) * 0.3;
  h.index *= Math.pow(1 + market, years);
  const crypto = (rng(s) - 0.45) * 1.6;
  h.crypto = Math.max(0, h.crypto * Math.exp(crypto * Math.sqrt(years)));
  h.house *= Math.pow(1.04, years);
  h.car *= Math.pow(0.85, years);
  h.debt *= Math.pow(s.flags.includes('creditCard') ? 1.24 : 1.06, years);

  const expenses = LIVING_COST[s.stage] * (h.house > 0 ? 0.65 : 1) * years + (s.flags.includes('addicted') ? 3000 * years : 0) + (s.flags.includes('vapes') ? 900 * years : 0) + (s.flags.includes('teenParent') ? 11000 * years : 0);
  const income = s.stage === 'retired' ? 18000 * years : s.salary * years;
  s.money += income - expenses;
  if (s.money < 0) {
    h.debt += -s.money;
    s.money = 0;
  }
  if (s.stage === 'teen') s.money += 20; // allowance

  const age = s.player.age;
  const aging = age > 35 ? 1 + (age - 35) / 20 : 1;
  applyAttrs(s, {
    physical: -BASE_DECAY.physical * years * aging,
    appearance: -BASE_DECAY.appearance * years * (age > 40 ? 1.4 : 1),
    intelligence: -BASE_DECAY.intelligence * years * (age > 70 ? 2 : 1),
    eq: -BASE_DECAY.eq * years,
  });
  if (years >= 1) {
    // Compressed years: the routine you've built keeps working for you.
    const habit = Math.min(years, 4) * 1.2;
    applyAttrs(s, { eq: habit * 0.5, intelligence: habit * 0.4, physical: habit * (s.ownedItems.includes('treadmill') ? 0.8 : 0.2) });
  }
  s.player.age += years;
  for (const n of s.npcs) n.age += years;
  return netWorth(s) - before;
}

/** Friends pull you toward their stats. */
export function friendInfluence(s: GameState) {
  for (const n of s.npcs) {
    if (n.friendship < 30) continue;
    const pull = n.friendship >= 70 ? 0.04 : 0.02;
    for (const k of ['physical', 'intelligence', 'eq'] as const) {
      const gap = n.attrs[k] - s.player.attrs[k];
      if (gap > 0) s.player.attrs[k] = clamp(s.player.attrs[k] + gap * pull);
    }
    if (n.vibe === 'troubled' || n.vibe === 'party') {
      if (rng(s) < 0.35) s.invitations.push({ npc: n.id, scene: 'party' });
    }
  }
}

export function sleepHoursAfter(lastSlot: Slot | undefined): number {
  switch (lastSlot) {
    case 'night':
      return 5;
    case 'evening':
      return 8.5;
    default:
      return 9;
  }
}

export type DeathCheck = { died: false } | { died: true; cause: string };

export function checkDeath(s: GameState): DeathCheck {
  const age = s.player.age;
  const span = lifespan(s);
  if (age > span + 3 || (age > span && rng(s) < 0.5)) return { died: true, cause: tr("old age") };
  if (s.flags.includes('addicted') && age > 18 && rng(s) < 0.015 * YEARS_PER_DAY[s.stage] * 12) return { died: true, cause: tr("an overdose") };
  if (age > 50 && s.player.attrs.physical < 15 && rng(s) < 0.04 * YEARS_PER_DAY[s.stage]) return { died: true, cause: tr("a heart attack") };
  return { died: false };
}

/** Night: sleep, hangovers, time passes, money and body change. Returns false if the player died. */
export function endDay(s: GameState): boolean {
  const lastSlot = s.plan[s.plan.length - 1]?.slot;
  const hours = sleepHoursAfter(lastSlot) - (s.impairment > 40 ? 1 : 0);
  const restore = hours * (s.ownedItems.includes('comfyBed') ? 12 : 10);
  s.needs.energy = clamp(s.needs.energy + restore);
  s.needs.hunger = clamp(s.needs.hunger - 25 + 35);
  s.needs.hygiene = clamp(s.needs.hygiene - 20);
  s.needs.fun = clamp(s.needs.fun - 5);
  s.needs.social = clamp(s.needs.social - 8);

  s.flags = s.flags.filter((f) => f !== 'hungover' && f !== 'skippedSleep');
  if (hours < 7) {
    s.sleepDebt += 1;
    s.flags.push('skippedSleep');
    applyAttrs(s, { physical: -0.6, intelligence: -0.3 });
    log(s, tr("Only {hours} hours of sleep.", { hours: hours }), 'bad');
    if (s.sleepDebt >= 2) unlock(s, 'sleep');
  } else s.sleepDebt = Math.max(0, s.sleepDebt - 1);

  if (s.impairment > 30) {
    s.flags.push('hungover');
    s.needs.energy = clamp(s.needs.energy - 25);
    s.needs.hunger = clamp(s.needs.hunger - 15);
    log(s, tr("You wake up with a pounding hangover."), 'bad');
    unlock(s, 'alcohol');
  }
  s.impairment = 0;
  if (mood(s.needs) < 0.3) unlock(s, 'burnout');

  friendInfluence(s);
  for (const n of s.npcs) {
    n.metToday = false;
    if (n.friendship > 0 && n.vibe !== 'mentor') n.friendship = Math.max(0, n.friendship - 0.5 * YEARS_PER_DAY[s.stage] * 12);
  }

  const years = YEARS_PER_DAY[s.stage];
  const hadIndex = s.holdings.index > 0;
  const gain = advanceYears(s, years);
  if (hadIndex && gain > 0 && years >= 1) unlock(s, 'compound');

  s.day += 1;
  s.clock = 7 * 60;
  s.plan = [];
  s.pickIndex = 0;

  const prev = s.stage;
  s.stage = stageFor(s.player.age, s);
  if (prev === 'teen' && s.player.age >= 18) {
    s.stage = 'young';
    s.queuedEvents.push('graduation');
  }
  if (prev === 'young' && s.stage === 'adult') {
    const job = bestJob(s);
    s.job = job.id;
    log(s, tr("Started a career as a {title} (${toLocaleString}/yr).", { title: job.title, toLocaleString: s.salary.toLocaleString() }), 'good');
  }
  if (prev !== 'retired' && s.stage === 'retired') log(s, tr("Retired. Time to enjoy what you built."), 'neutral');

  const d = checkDeath(s);
  if (d.died) {
    s.alive = false;
    s.causeOfDeath = d.cause;
    return false;
  }
  return true;
}

/** A raise applies to whatever pays you now: the hourly wage while young, the salary once you have a career. */
export function giveRaise(s: GameState, pct: number) {
  if (s.salary > 0 && (s.stage === 'adult' || s.job)) s.salary = Math.round(s.salary * (1 + pct));
  else s.wage = Math.round(s.wage * (1 + pct) * 100) / 100;
}

export function die(s: GameState, cause: string) {
  s.alive = false;
  s.causeOfDeath = cause;
  log(s, tr("Died from {cause}.", { cause: cause }), 'bad');
}

export function startDayReport(s: GameState) {
  s.report = { attrsBefore: { ...s.player.attrs }, moneyBefore: netWorth(s), lines: [], lessons: [] };
}
