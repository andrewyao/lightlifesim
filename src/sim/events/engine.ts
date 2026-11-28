import { tr } from '../../i18n';
import { applyAttrs, applyNeeds, checkChance, clamp, failureOdds } from '../attributes';
import { die, log, unlock } from '../life';
import { rng } from '../rng';
import type { Attr, GameState, Npc, SceneId } from '../types';
import { EVENTS } from './index';
import { MILESTONES } from './milestones';
import type { Choice, EventCtx, GameEvent, Outcome } from './types';

const ALL: GameEvent[] = [...EVENTS, ...MILESTONES];
const BY_ID: Record<string, GameEvent> = Object.fromEntries(ALL.map((e) => [e.id, e]));

export interface ActiveEvent {
  event: GameEvent;
  ctx: EventCtx;
  choices: Choice[];
}

export function makeCtx(s: GameState, actor?: Npc): EventCtx {
  return {
    s,
    r: () => rng(s),
    check: (attr: Attr, difficulty: number) => rng(s) < checkChance(s, attr, difficulty),
    bad: (base: number) => rng(s) < failureOdds(s, base),
    actor,
    actorName: actor?.name ?? tr('Someone'),
  };
}

function eligible(s: GameState, e: GameEvent, scene: SceneId, trigger: GameEvent['trigger']): boolean {
  if (e.trigger !== trigger) return false;
  if (!e.scenes.includes(scene)) return false;
  const age = s.player.age;
  if (e.minAge !== undefined && age < e.minAge) return false;
  if (e.maxAge !== undefined && age > e.maxAge) return false;
  if (e.once && s.firedEventsEver[e.id]) return false;
  if (s.sceneEventsFired.includes(e.id)) return false;
  if (e.when && !e.when(s)) return false;
  return true;
}

function pickActor(s: GameState, e: GameEvent, present: Npc[]): Npc | undefined {
  if (!e.actorVibe) return undefined;
  const pool = present.filter((n) => e.actorVibe!.includes(n.vibe));
  const from = pool.length ? pool : s.npcs.filter((n) => e.actorVibe!.includes(n.vibe));
  return from.length ? from[Math.floor(rng(s) * from.length)] : undefined;
}

function activate(s: GameState, e: GameEvent, present: Npc[]): ActiveEvent {
  s.sceneEventsFired.push(e.id);
  s.firedEventsEver[e.id] = (s.firedEventsEver[e.id] ?? 0) + 1;
  const ctx = makeCtx(s, pickActor(s, e, present));
  const choices = e.choices.filter((c) => !c.gate || Object.entries(c.gate).every(([k, v]) => s.player.attrs[k as Attr] >= (v ?? 0)));
  return { event: e, ctx, choices };
}

function choose(s: GameState, scene: SceneId, trigger: GameEvent['trigger'], present: Npc[]): ActiveEvent | null {
  const pool = ALL.filter((e) => (e.weight ?? 1) > 0 && eligible(s, e, scene, trigger));
  if (!pool.length) return null;
  const total = pool.reduce((a, e) => a + (e.weight ?? 1), 0);
  let r = rng(s) * total;
  for (const e of pool) {
    r -= e.weight ?? 1;
    if (r <= 0) return activate(s, e, present);
  }
  return activate(s, pool[pool.length - 1], present);
}

/** About 1.3 random events per full scene, more at parties and bars. */
export function rollRandom(s: GameState, scene: SceneId, present: Npc[], minutes: number): ActiveEvent | null {
  const perScene = scene === 'party' || scene === 'pub' ? 2.6 : scene === 'home' ? 0.8 : 1.5;
  if (s.sceneEventsFired.length >= 3) return null;
  if (rng(s) > (perScene / 180) * minutes) return null;
  return choose(s, scene, 'random', present);
}

/** Action-triggered events fire with high probability so the cause → effect link is felt. */
export function afterAction(s: GameState, scene: SceneId, actionId: string, present: Npc[]): ActiveEvent | null {
  if (rng(s) > 0.7) return null;
  return choose(s, scene, `action:${actionId}`, present);
}

export function byId(s: GameState, id: string, present: Npc[]): ActiveEvent | null {
  const e = BY_ID[id];
  return e ? activate(s, e, present) : null;
}

export interface Applied {
  outcome: Outcome;
  newLesson?: string;
  deltas: { text: string; bad: boolean }[];
}

export function applyOutcome(s: GameState, ev: ActiveEvent, o: Outcome): Applied {
  const deltas: Applied['deltas'] = [];
  const fmt = (n: number) => (n > 0 ? `+${Math.round(n * 10) / 10}` : `${Math.round(n * 10) / 10}`);
  if (o.attrs) {
    const before = { ...s.player.attrs };
    applyAttrs(s, o.attrs);
    for (const k of Object.keys(o.attrs) as Attr[]) {
      const d = s.player.attrs[k] - before[k];
      if (Math.abs(d) >= 0.05) deltas.push({ text: `${LABEL[k] ?? k} ${fmt(d)}`, bad: d < 0 });
    }
  }
  if (o.needs) applyNeeds(s, o.needs);
  if (o.money) {
    if (o.money < 0 && s.money < -o.money) {
      s.holdings.debt += -o.money - s.money;
      s.money = 0;
    } else s.money += o.money;
    deltas.push({ text: `$${fmt(o.money)}`, bad: o.money < 0 });
  }
  if (o.impairment) {
    s.impairment = clamp(s.impairment + o.impairment);
    s.peakImpairment = Math.max(s.peakImpairment, s.impairment);
    deltas.push({ text: `${tr('Impairment')} ${fmt(o.impairment)}`, bad: o.impairment > 0 });
  }
  for (const f of o.addFlags ?? []) if (!s.flags.includes(f)) s.flags.push(f);
  if (o.removeFlags) s.flags = s.flags.filter((f) => !o.removeFlags!.includes(f));
  const actor = ev.ctx.actor;
  if (actor && o.friendship) {
    actor.friendship = clamp(actor.friendship + o.friendship, -100, 100);
    deltas.push({ text: `${actor.name} ${o.friendship > 0 ? '♥' : '💔'} ${fmt(o.friendship)}`, bad: o.friendship < 0 });
  }
  if (actor && o.romance) actor.romance = clamp(actor.romance + o.romance);
  const newLesson = unlock(s, o.lesson) ? o.lesson : undefined;
  log(s, `${ev.event.icon} ${ev.event.title}: ${o.text}`, o.tone ?? 'neutral');
  if (o.next) s.queuedEvents.unshift(o.next);
  if (o.death) die(s, o.death);
  return { outcome: o, newLesson, deltas };
}

const LABEL: Record<string, string> = { physical: tr('Physical'), appearance: tr('Appearance'), intelligence: tr('Intelligence'), eq: tr('EQ') };
