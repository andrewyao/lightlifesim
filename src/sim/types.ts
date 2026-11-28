export const ATTRS = ['physical', 'appearance', 'intelligence', 'eq'] as const;
export type Attr = (typeof ATTRS)[number];
export type Attributes = Record<Attr, number>;

export const NEEDS = ['energy', 'hunger', 'fun', 'social', 'hygiene'] as const;
export type Need = (typeof NEEDS)[number];
export type Needs = Record<Need, number>;

export type Gender = 'male' | 'female';

export interface Look {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'bun' | 'curly' | 'buzz';
  shirt: string;
  pants: string;
  build: number;
  /** player-only extras */
  /** 'glasses' is from older saves; glasses are their own option now */
  accessory?: 'none' | 'backpack' | 'headphones' | 'cap' | 'glasses';
  glasses?: 'none' | 'round' | 'square' | 'sun';
  eyes?: string;
}

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  look: Look;
  attrs: Attributes;
}

export type Vibe = 'studious' | 'sporty' | 'party' | 'kind' | 'popular' | 'troubled' | 'mentor';

export interface Npc extends Person {
  vibe: Vibe;
  /** -100..100 */
  friendship: number;
  /** 0..100 */
  romance: number;
  dating: boolean;
  metToday: boolean;
}

export type SceneId =
  | 'home'
  | 'school'
  | 'library'
  | 'gym'
  | 'park'
  | 'mall'
  | 'work'
  | 'party'
  | 'pub'
  | 'church';

export type Slot = 'morning' | 'afternoon' | 'evening' | 'night';

export type Stage = 'teen' | 'young' | 'adult' | 'retired';

export type Education = 'none' | 'highschool' | 'trade' | 'college';

export interface Holdings {
  savings: number;
  index: number;
  crypto: number;
  house: number;
  car: number;
  debt: number;
}

export type Flag =
  | 'vapes'
  | 'addicted'
  | 'record'
  | 'suspended'
  | 'teenParent'
  | 'sti'
  | 'leakedPhoto'
  | 'creditCard'
  | 'hungover'
  | 'skippedSleep'
  | 'cheated'
  | 'injured';

export interface PlanPick {
  scene: SceneId;
  slot: Slot;
  label: string;
  withNpc?: string;
}

export interface DailyGoal {
  id: string;
  text: string;
  icon: string;
  kind: 'action' | 'social' | 'sober';
  actions: string[];
  target: number;
  progress: number;
  done: boolean;
  reward: Partial<Attributes>;
  scene?: SceneId;
}

export interface LogEntry {
  age: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface DayReport {
  attrsBefore: Attributes;
  moneyBefore: number;
  lines: string[];
  lessons: string[];
}

export interface GameState {
  version: 1;
  seed: number;
  player: Person;
  npcs: Npc[];
  needs: Needs;
  impairment: number;
  money: number;
  holdings: Holdings;
  ownedItems: string[];
  flags: Flag[];
  lessons: string[];
  log: LogEntry[];
  day: number;
  /** game minutes since midnight */
  clock: number;
  stage: Stage;
  education: Education;
  job: string | null;
  plan: PlanPick[];
  pickIndex: number;
  sceneMinutesLeft: number;
  sceneEventsFired: string[];
  firedEventsEver: Record<string, number>;
  report: DayReport;
  freeWill: boolean;
  alive: boolean;
  causeOfDeath: string | null;
  sleepDebt: number;
  gpa: number;
  /** event ids to show at the start of the next scene (milestones, chained beats) */
  queuedEvents: string[];
  /** npc ids who invited the player to something for the next plan */
  invitations: { npc: string; scene: SceneId }[];
  wage: number;
  salary: number;
  dailyGoals: DailyGoal[];
  lifeGoalsDone: string[];
  stars: number;
  /** highest impairment reached in the current scene */
  peakImpairment: number;
  /** true while a scene is in progress, so a reload resumes it instead of restarting it */
  midScene: boolean;
}
