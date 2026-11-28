import { describe, expect, it } from 'vitest';
import { checkChance, failureOdds, lifespan, netWorth } from './attributes';
import { ACTIONS } from './actions';
import { applyOutcome, makeCtx } from './events/engine';
import { MILESTONES } from './events/milestones';
import { advanceYears, endDay, giveRaise } from './life';
import { spend } from './finance';
import { commitPlan, optionsFor, suggestPicks } from './planner';
import { newGame } from './state';
import { applyActionSlice } from './tick';
import { findPath, makeGrid } from '../world/pathfinding';
import { checkLifeGoals, goalsOnAction, goalsOnLeave, makeDailyGoals } from './goals';

const fresh = () =>
  newGame({ name: 'T', gender: 'female', look: { skin: '#fff', hair: '#000', hairStyle: 'short', shirt: '#f00', pants: '#00f', build: 1 } }, 42);

describe('activities', () => {
  it('studying raises intelligence and working out raises physical', () => {
    const s = fresh();
    applyActionSlice(s, ACTIONS.study, 1);
    applyActionSlice(s, ACTIONS.workout, 1);
    expect(s.player.attrs.intelligence).toBeGreaterThan(40);
    expect(s.player.attrs.physical).toBeGreaterThan(40);
  });

  it('a drink raises impairment', () => {
    const s = fresh();
    applyActionSlice(s, ACTIONS.drink, 1);
    expect(s.impairment).toBe(22);
  });

  it('low mood makes the same activity less effective', () => {
    const happy = fresh();
    const tired = fresh();
    for (const k of ['energy', 'hunger', 'fun', 'social', 'hygiene'] as const) tired.needs[k] = 5;
    applyActionSlice(happy, ACTIONS.study, 1);
    applyActionSlice(tired, ACTIONS.study, 1);
    expect(happy.player.attrs.intelligence - 40).toBeGreaterThan((tired.player.attrs.intelligence - 40) * 1.4);
  });
});

describe('money', () => {
  it('cash does not grow but an index fund compounds over decades', () => {
    const s = fresh();
    s.stage = 'adult';
    s.salary = 0;
    s.money = 0;
    s.holdings.index = 1000;
    s.holdings.savings = 1000;
    const cash = 1000;
    for (let i = 0; i < 25; i++) advanceYears(s, 2);
    expect(s.holdings.savings).toBeGreaterThan(cash * 2);
    expect(s.holdings.index).toBeGreaterThan(s.holdings.savings);
  });

  it('bills you cannot pay become debt', () => {
    const s = fresh();
    s.stage = 'adult';
    s.salary = 0;
    s.money = 100;
    advanceYears(s, 1);
    expect(s.money).toBe(0);
    expect(s.holdings.debt).toBeGreaterThan(0);
    expect(netWorth(s)).toBeLessThan(0);
  });
});

describe('EQ, impairment and health', () => {
  it('higher EQ lowers failure odds, impairment raises them', () => {
    const s = fresh();
    const base = failureOdds(s, 0.3);
    s.player.attrs.eq = 90;
    expect(failureOdds(s, 0.3)).toBeLessThan(base);
    s.impairment = 80;
    expect(failureOdds(s, 0.3)).toBeGreaterThan(base);
  });

  it('impairment makes attribute checks harder', () => {
    const s = fresh();
    const sober = checkChance(s, 'intelligence', 40);
    s.impairment = 70;
    expect(checkChance(s, 'intelligence', 40)).toBeLessThan(sober / 2);
  });

  it('a fit body means a longer expected life', () => {
    const s = fresh();
    const base = lifespan(s);
    s.player.attrs.physical = 95;
    expect(lifespan(s)).toBeGreaterThan(base + 8);
    s.flags.push('addicted');
    expect(lifespan(s)).toBeLessThan(base + 8);
  });
});

describe('days and life stages', () => {
  it('a late night costs sleep and drinking leaves a hangover', () => {
    const s = fresh();
    s.plan = [{ scene: 'party', slot: 'night', label: 'Party' }];
    s.impairment = 50;
    endDay(s);
    expect(s.flags).toContain('hungover');
    expect(s.flags).toContain('skippedSleep');
    expect(s.impairment).toBe(0);
    expect(s.day).toBe(2);
  });

  it('turning 18 queues graduation, and graduation sets education', () => {
    const s = fresh();
    s.player.age = 17.99;
    s.plan = [{ scene: 'home', slot: 'evening', label: 'Home' }];
    endDay(s);
    expect(s.stage).toBe('young');
    expect(s.queuedEvents).toContain('graduation');
    const grad = MILESTONES[0];
    const ev = { event: grad, ctx: makeCtx(s), choices: grad.choices };
    const trade = grad.choices.find((c) => c.label.startsWith('Trade'))!;
    applyOutcome(s, ev, trade.resolve(ev.ctx));
    expect(s.education).toBe('trade');
  });

  it('weekday mornings at school are required; skipping hurts GPA', () => {
    const s = fresh();
    s.day = 1;
    const morning = optionsFor(s, 'morning');
    expect(morning[0].required).toBe(true);
    const gpa = s.gpa;
    commitPlan(s, [morning[1]]);
    expect(s.gpa).toBeLessThan(gpa);
  });

  it('a whole life eventually ends', () => {
    const s = fresh();
    let days = 0;
    while (s.alive && days < 2000) {
      s.plan = [{ scene: 'home', slot: 'evening', label: 'Home' }];
      if (s.queuedEvents.includes('graduation')) {
        s.queuedEvents = [];
        s.education = 'college';
      }
      endDay(s);
      days++;
    }
    expect(s.alive).toBe(false);
    expect(s.player.age).toBeGreaterThan(55);
    expect(days).toBeLessThan(200);
  });
});

describe('pathfinding', () => {
  it('walks around an obstacle', () => {
    const g = makeGrid(5, [{ x: 0, z: 0, w: 6, d: 1 }]);
    const path = findPath(g, [0, -3], [0, 3]);
    expect(path[path.length - 1]).toEqual([0, 3]);
    expect(path.length).toBeGreaterThan(1);
    for (const [x, z] of path.slice(0, -1)) expect(Math.abs(x) > 3 || Math.abs(z) > 0.5).toBe(true);
  });
});

describe('goals', () => {
  it('the plan creates one goal per scene plus a social goal, and actions complete them', () => {
    const s = fresh();
    const morning = optionsFor(s, 'morning')[0];
    const gym = optionsFor(s, 'afternoon').find((o) => o.scene === 'gym')!;
    commitPlan(s, [morning, gym]);
    expect(s.dailyGoals.map((g) => g.kind)).toEqual(['action', 'action', 'social']);
    const workout = s.dailyGoals.find((g) => g.actions.includes('workout'))!;
    const phys = s.player.attrs.physical;
    expect(goalsOnAction(s, 'workout')).toEqual([]);
    expect(goalsOnAction(s, 'treadmill').map((g) => g.id)).toEqual([workout.id]);
    expect(workout.done).toBe(true);
    expect(s.player.attrs.physical).toBeGreaterThan(phys);
    expect(s.stars).toBe(1);
  });

  it('"stay in control" fails if you got drunk at the party', () => {
    const s = fresh();
    s.plan = [{ scene: 'party', slot: 'evening', label: 'Party' }];
    s.dailyGoals = makeDailyGoals(s);
    const sober = s.dailyGoals.find((g) => g.kind === 'sober');
    expect(sober).toBeDefined();
    s.peakImpairment = 45;
    expect(goalsOnLeave(s, 'party')).toEqual([]);
    s.peakImpairment = 10;
    expect(goalsOnLeave(s, 'party')).toHaveLength(1);
  });

  it('life goals are awarded once', () => {
    const s = fresh();
    s.holdings.index = 100;
    expect(checkLifeGoals(s).map((g) => g.id)).toContain('invest');
    expect(checkLifeGoals(s).map((g) => g.id)).not.toContain('invest');
  });
});

describe('review fixes', () => {
  it('a down payment comes out of cash first, then savings', () => {
    const s = fresh();
    s.money = 15000;
    s.holdings.savings = 10000;
    expect(spend(s, 20000)).toBe(true);
    expect(s.money).toBe(0);
    expect(s.holdings.savings).toBe(5000);
    expect(spend(s, 20000)).toBe(false);
    expect(s.holdings.savings).toBe(5000);
  });

  it('a raise goes to wage as a teen and to salary with a career', () => {
    const s = fresh();
    giveRaise(s, 0.1);
    expect(s.wage).toBeCloseTo(15.4);
    s.stage = 'adult';
    s.job = 'analyst';
    s.salary = 50000;
    giveRaise(s, 0.2);
    expect(s.salary).toBe(60000);
  });

  it('an unreachable target walks to the nearest reachable spot, not through walls', () => {
    const g = makeGrid(5, [{ x: 0, z: 0, w: 2.5, d: 2.5 }]);
    const path = findPath(g, [-4, -4], [0, 0]);
    const [ex, ez] = path[path.length - 1];
    expect(Math.abs(ex) > 1 || Math.abs(ez) > 1).toBe(true);
  });
});

describe('pathfinding into a closed pocket', () => {
  it('stops outside instead of walking through the walls', () => {
    const walls = [
      { x: 0, z: -2, w: 5, d: 0.5 },
      { x: 0, z: 2, w: 5, d: 0.5 },
      { x: -2, z: 0, w: 0.5, d: 5 },
      { x: 2, z: 0, w: 0.5, d: 5 },
    ];
    const g = makeGrid(6, walls);
    const path = findPath(g, [-5, -5], [0, 0]);
    for (const [x, z] of path) expect(Math.abs(x) > 2.2 || Math.abs(z) > 2.2).toBe(true);
  });
});

describe('suggested plan', () => {
  it('pre-picks the place that boosts the weakest attribute, keeps school, never a party', () => {
    const s = fresh();
    s.day = 1;
    s.player.attrs = { physical: 50, appearance: 50, intelligence: 20, eq: 45, };
    s.money = 5000;
    const picks = suggestPicks(s, ['morning', 'afternoon', 'evening']);
    expect(picks.get('morning')?.scene).toBe('school');
    expect(picks.get('afternoon')?.scene).toBe('library');
    expect(picks.has('evening')).toBe(false);
    for (const p of picks.values()) expect(p.risk).toBeLessThan(2);
  });

  it('weak physical → gym', () => {
    const s = fresh();
    s.day = 3;
    s.money = 5000;
    s.player.attrs = { physical: 10, appearance: 60, intelligence: 60, eq: 60 };
    const picks = suggestPicks(s, ['morning', 'afternoon', 'evening', 'night']);
    expect([...picks.values()].some((p) => p.scene === 'gym')).toBe(true);
    expect(picks.has('evening')).toBe(false);
    expect([...picks.values()].every((p) => p.scene !== 'party' && p.scene !== 'pub')).toBe(true);
  });
});
