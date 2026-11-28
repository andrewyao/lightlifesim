import { tr } from '../i18n';
import { netWorth } from './attributes';
import type { Attributes, GameState, Gender, Look, Npc, Person, Vibe } from './types';

export const SKINS = ['#ffe0c7', '#f5c9a6', '#e0ac82', '#c68a5e', '#9c6644', '#6b4430'];
export const HAIRS = ['#1f1a17', '#4a3020', '#8b5a2b', '#d9b26f', '#e6643c', '#7b5cd6'];
export const SHIRTS = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#f15bb5', '#ff8c42', '#ffffff'];
export const PANTS = ['#264653', '#3d405b', '#6d597a', '#2b2d42', '#8d99ae', '#a68a64'];
export const EYES = ['#5b3a1e', '#2e7dd1', '#3a9d5d', '#7b5cd6', '#8a8a8a', '#1b1b1b'];
export const HAIR_STYLES: Look['hairStyle'][] = ['short', 'long', 'bun', 'curly', 'buzz'];

interface NpcSeed {
  name: string;
  gender: Gender;
  vibe: Vibe;
  attrs: Attributes;
  look: Look;
  ageOffset?: number;
}

const L = (skin: number, hair: number, hairStyle: Look['hairStyle'], shirt: number, pants: number, build = 1): Look => ({
  skin: SKINS[skin], hair: HAIRS[hair], hairStyle, shirt: SHIRTS[shirt], pants: PANTS[pants], build,
});
const at = (physical: number, appearance: number, intelligence: number, eq: number): Attributes => ({ physical, appearance, intelligence, eq });

const CAST: NpcSeed[] = [
  { name: 'Maya', gender: 'female', vibe: 'studious', attrs: at(45, 55, 82, 60), look: { ...L(2, 0, 'bun', 3, 0), glasses: 'round' } },
  { name: 'Jake', gender: 'male', vibe: 'party', attrs: at(62, 70, 38, 42), look: L(0, 3, 'short', 0, 1, 1.1) },
  { name: 'Priya', gender: 'female', vibe: 'kind', attrs: at(50, 60, 65, 85), look: L(3, 0, 'long', 6, 2) },
  { name: 'Marcus', gender: 'male', vibe: 'sporty', attrs: at(85, 65, 50, 55), look: L(5, 0, 'buzz', 2, 3, 1.15) },
  { name: 'Chloe', gender: 'female', vibe: 'popular', attrs: at(60, 85, 55, 50), look: L(1, 3, 'long', 5, 4) },
  { name: 'Tyler', gender: 'male', vibe: 'troubled', attrs: at(50, 55, 45, 30), look: L(1, 1, 'curly', 7, 3) },
  { name: 'Sofia', gender: 'female', vibe: 'sporty', attrs: at(80, 68, 58, 62), look: L(2, 1, 'bun', 4, 0) },
  { name: 'Ethan', gender: 'male', vibe: 'studious', attrs: at(40, 48, 85, 45), look: { ...L(0, 2, 'short', 1, 5), glasses: 'square' } },
  { name: 'Zoe', gender: 'female', vibe: 'party', attrs: at(55, 75, 42, 48), look: L(0, 4, 'curly', 0, 2) },
  { name: 'Noah', gender: 'male', vibe: 'kind', attrs: at(58, 58, 62, 78), look: L(4, 0, 'curly', 3, 0) },
  { name: 'Ava', gender: 'female', vibe: 'troubled', attrs: at(45, 62, 52, 35), look: L(1, 5, 'short', 4, 1) },
  { name: 'Leo', gender: 'male', vibe: 'popular', attrs: at(68, 80, 55, 58), look: L(3, 1, 'short', 6, 4) },
  { name: 'Coach Rivera', gender: 'male', vibe: 'mentor', attrs: at(75, 60, 70, 88), look: L(3, 0, 'buzz', 2, 0, 1.1), ageOffset: 30 },
];

export function makeNpcs(playerAge: number): Npc[] {
  return CAST.map((c, i) => ({
    id: `npc${i}`,
    name: c.name,
    gender: c.gender,
    age: playerAge + (c.ageOffset ?? 0),
    look: c.look,
    attrs: { ...c.attrs },
    vibe: c.vibe,
    friendship: c.vibe === 'mentor' ? 20 : 0,
    romance: 0,
    dating: false,
    metToday: false,
  }));
}

export function newGame(player: Omit<Person, 'id' | 'age' | 'attrs'>, seed = Date.now() | 0): GameState {
  const age = 14;
  const s: GameState = {
    version: 1,
    seed,
    player: { ...player, id: 'player', age, attrs: at(40, 40, 40, 40) },
    npcs: makeNpcs(age),
    needs: { energy: 85, hunger: 70, fun: 60, social: 55, hygiene: 75 },
    impairment: 0,
    money: 150,
    holdings: { savings: 0, index: 0, crypto: 0, house: 0, car: 0, debt: 0 },
    ownedItems: [],
    flags: [],
    lessons: [],
    log: [{ age, text: tr("Started high school."), tone: 'neutral' }],
    day: 1,
    clock: 7 * 60,
    stage: 'teen',
    education: 'none',
    job: null,
    plan: [],
    pickIndex: 0,
    sceneMinutesLeft: 0,
    sceneEventsFired: [],
    firedEventsEver: {},
    report: { attrsBefore: at(40, 40, 40, 40), moneyBefore: 150, lines: [], lessons: [] },
    freeWill: true,
    alive: true,
    causeOfDeath: null,
    sleepDebt: 0,
    gpa: 2.8,
    queuedEvents: [],
    invitations: [],
    wage: 14,
    salary: 0,
    dailyGoals: [],
    lifeGoalsDone: [],
    stars: 0,
    peakImpairment: 0,
    midScene: false,
  };
  s.report.moneyBefore = netWorth(s);
  return s;
}

export function npcById(s: GameState, id: string | undefined): Npc | undefined {
  return id ? s.npcs.find((n) => n.id === id) : undefined;
}
