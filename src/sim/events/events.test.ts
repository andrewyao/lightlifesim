import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../actions';
import { LESSON_BY_ID } from '../lessons';
import type { GameState, Npc, SceneId } from '../types';
import { ADULT_EVENTS } from './adult';
import { EVENT_BY_ID, EVENTS } from './index';
import { TEEN_EVENTS } from './teen';
import type { EventCtx, Outcome } from './types';

const SCENES: SceneId[] = ['home', 'school', 'library', 'gym', 'park', 'mall', 'work', 'party', 'pub', 'church'];

const look = { skin: '#fff', hair: '#000', hairStyle: 'short' as const, shirt: '#f00', pants: '#00f', build: 1 };

const actor: Npc = {
  id: 'npc0',
  name: 'Sam',
  gender: 'female',
  age: 16,
  look,
  attrs: { physical: 50, appearance: 50, intelligence: 50, eq: 50 },
  vibe: 'party',
  friendship: 0,
  romance: 0,
  dating: true,
  metToday: false,
};

function fixture(impairment: number): GameState {
  return {
    version: 1,
    seed: 1,
    player: { id: 'player', name: 'You', gender: 'male', age: 16, look, attrs: { physical: 50, appearance: 50, intelligence: 50, eq: 50 } },
    npcs: [{ ...actor }],
    needs: { energy: 50, hunger: 50, fun: 50, social: 50, hygiene: 50 },
    impairment,
    money: 2000,
    holdings: { savings: 1000, index: 0, crypto: 0, house: 0, car: 0, debt: 0 },
    ownedItems: [],
    flags: [],
    lessons: [],
    log: [],
    day: 1,
    clock: 22 * 60,
    stage: 'teen',
    education: 'none',
    job: null,
    plan: [],
    pickIndex: 0,
    sceneMinutesLeft: 60,
    sceneEventsFired: [],
    firedEventsEver: {},
    report: { attrsBefore: { physical: 50, appearance: 50, intelligence: 50, eq: 50 }, moneyBefore: 2000, lines: [], lessons: [] },
    freeWill: false,
    alive: true,
    causeOfDeath: null,
    sleepDebt: 0,
    gpa: 3,
    queuedEvents: [],
    invitations: [],
    wage: 12,
    salary: 40000,
    dailyGoals: [],
    lifeGoalsDone: [],
    stars: 0,
    peakImpairment: 0,
    midScene: false,
  };
}

/** Each scenario fixes the sequence of check/bad answers; past the end of the list the last value repeats. */
function ctx(opts: { checks: boolean[]; bads: boolean[]; r: number; impairment: number }): EventCtx {
  let ci = 0;
  let bi = 0;
  const next = (xs: boolean[], i: number) => xs[Math.min(i, xs.length - 1)];
  return {
    s: fixture(opts.impairment),
    r: () => opts.r,
    check: () => next(opts.checks, ci++),
    bad: () => next(opts.bads, bi++),
    actor: { ...actor },
    actorName: actor.name,
  };
}

const SEQS = [[true], [false], [true, false], [false, true]];
const SCENARIOS = SEQS.flatMap((checks) =>
  SEQS.flatMap((bads) => [0, 0.99].flatMap((r) => [0, 60].map((impairment) => ({ checks, bads, r, impairment })))),
);

function allOutcomes(): { where: string; o: Outcome }[] {
  const out: { where: string; o: Outcome }[] = [];
  for (const e of EVENTS) {
    e.choices.forEach((c, i) => {
      for (const sc of SCENARIOS) out.push({ where: `${e.id}#${i} ${JSON.stringify(sc)}`, o: c.resolve(ctx(sc)) });
    });
  }
  return out;
}

describe('event catalog', () => {
  it('meets the requested size', () => {
    expect(TEEN_EVENTS.length).toBeGreaterThanOrEqual(22);
    expect(ADULT_EVENTS.length).toBeGreaterThanOrEqual(10);
  });

  it('has unique ids and an index covering every event', () => {
    const ids = EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(EVENT_BY_ID).sort()).toEqual([...ids].sort());
  });

  it('uses only valid scenes and existing action triggers', () => {
    for (const e of EVENTS) {
      expect(e.scenes.length, e.id).toBeGreaterThan(0);
      for (const sc of e.scenes) expect(SCENES, e.id).toContain(sc);
      if (e.trigger !== 'random') {
        const id = e.trigger.slice('action:'.length);
        expect(ACTIONS[id], `${e.id} -> ${id}`).toBeDefined();
        expect(ACTIONS[id].triggers, `${id} must set triggers`).toBe(true);
      }
    }
  });

  it('offers 2-4 choices with at least one safe option and renders text', () => {
    for (const e of EVENTS) {
      expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.choices.length, e.id).toBeLessThanOrEqual(4);
      expect(e.choices.some((c) => c.tone === 'safe'), e.id).toBe(true);
      expect(e.text(ctx(SCENARIOS[0])).trim(), e.id).not.toBe('');
      for (const c of e.choices) expect(c.label.trim(), e.id).not.toBe('');
    }
  });

  it('every outcome of every branch has text, a known lesson and a valid chain', () => {
    for (const { where, o } of allOutcomes()) {
      expect(o.text.trim(), where).not.toBe('');
      if (o.lesson !== undefined) expect(LESSON_BY_ID[o.lesson], `${where} lesson ${o.lesson}`).toBeDefined();
      if (o.next !== undefined) expect(EVENT_BY_ID[o.next], `${where} next ${o.next}`).toBeDefined();
    }
  });

  it('only allows the party pill to kill when already impaired', () => {
    const pill = EVENT_BY_ID['party_pill'].choices[0];
    const sober = pill.resolve(ctx({ checks: [true], bads: [true], r: 0, impairment: 0 }));
    const drunk = pill.resolve(ctx({ checks: [true], bads: [true], r: 0, impairment: 60 }));
    expect(sober.death).toBeUndefined();
    expect(drunk.death).toBeDefined();
  });

  it('a successful raise talk bumps the hourly wage', () => {
    const c = ctx({ checks: [true], bads: [false], r: 0, impairment: 0 });
    EVENT_BY_ID['work_ask_raise'].choices[0].resolve(c);
    expect(c.s.wage).toBeGreaterThan(12);
  });

  it('nudges GPA within 0..4 on the test', () => {
    const c = ctx({ checks: [true], bads: [false], r: 0, impairment: 0 });
    EVENT_BY_ID['school_test'].choices[0].resolve(c);
    expect(c.s.gpa).toBeCloseTo(3.12);
    const low = ctx({ checks: [false], bads: [false], r: 0, impairment: 0 });
    low.s.gpa = 0;
    EVENT_BY_ID['school_test'].choices[1].resolve(low);
    expect(low.s.gpa).toBe(0);
  });
});
