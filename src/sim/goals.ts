import { msg, tr } from '../i18n';
import { applyAttrs, assetScore, netWorth } from './attributes';
import { log, unlock } from './life';
import type { Attr, Attributes, DailyGoal, GameState, SceneId } from './types';

interface GoalTemplate {
  text: string;
  icon: string;
  actions?: string[];
  kind: DailyGoal['kind'];
  target: number;
  reward: Partial<Attributes>;
  ok?: (s: GameState) => boolean;
}

/** One goal per planned scene, so the day's plan tells you what to aim for in each place. */
const BY_SCENE: Record<SceneId, GoalTemplate[]> = {
  school: [
    { text: msg("Pay attention in 2 classes"), icon: '✏️', actions: ['attendClass'], kind: 'action', target: 2, reward: { intelligence: 1 } },
    { text: msg("Ask the teacher a question"), icon: '🙋', actions: ['askQuestion'], kind: 'action', target: 1, reward: { eq: 0.5, intelligence: 0.5 } },
  ],
  library: [
    { text: msg("Study at the library"), icon: '🤓', actions: ['study', 'studyGroup'], kind: 'action', target: 1, reward: { intelligence: 1 } },
    { text: msg("Read about investing"), icon: '📈', actions: ['researchMoney'], kind: 'action', target: 1, reward: { intelligence: 0.5 } },
  ],
  gym: [{ text: msg("Do 2 workouts"), icon: '🏋️', actions: ['workout', 'treadmill', 'basketball', 'yoga'], kind: 'action', target: 2, reward: { physical: 1 } }],
  park: [
    { text: msg("Go for a jog"), icon: '👟', actions: ['jog', 'basketball'], kind: 'action', target: 1, reward: { physical: 0.8 } },
    { text: msg("Volunteer at the clean-up"), icon: '🧹', actions: ['volunteer'], kind: 'action', target: 1, reward: { eq: 1 } },
  ],
  mall: [
    { text: msg("Upgrade your look"), icon: '✂️', actions: ['haircut', 'buyClothes'], kind: 'action', target: 1, reward: { appearance: 1 }, ok: (s) => s.money >= 35 },
    { text: msg("Window shop without buying"), icon: '👀', actions: ['browse'], kind: 'action', target: 1, reward: { eq: 0.5 } },
  ],
  work: [
    { text: msg("Work a full shift"), icon: '💼', actions: ['shift'], kind: 'action', target: 1, reward: { eq: 0.5 } },
    { text: msg("Help 2 customers"), icon: '🤝', actions: ['helpCustomer'], kind: 'action', target: 2, reward: { eq: 1 } },
  ],
  party: [
    { text: msg("Have fun and stay in control"), icon: '🧠', kind: 'sober', target: 1, reward: { eq: 1.5 } },
  ],
  church: [
    { text: msg('Serve a community meal'), icon: '🍲', actions: ['serveMeals'], kind: 'action', target: 1, reward: { eq: 1.5 } },
    { text: msg('Spend time with the seniors'), icon: '👵', actions: ['visitElders'], kind: 'action', target: 1, reward: { eq: 1 } },
  ],
  pub: [{ text: msg("Stay in control tonight"), icon: '🧠', kind: 'sober', target: 1, reward: { eq: 1.5 } }],
  home: [
    { text: msg("Do homework or read"), icon: '📚', actions: ['homework', 'read', 'onlineCourse'], kind: 'action', target: 1, reward: { intelligence: 1 } },
    { text: msg("Shower and get ready"), icon: '🚿', actions: ['shower', 'groom'], kind: 'action', target: 1, reward: { appearance: 0.8 } },
  ],
};

const SOCIAL_GOAL: GoalTemplate = { text: msg("Have 2 good chats with people"), icon: '💬', kind: 'social', target: 2, reward: { eq: 1 } };

/** Build today's goals from the plan: one per scene (the first that fits) plus a social goal, max 4. */
export function makeDailyGoals(s: GameState): DailyGoal[] {
  const out: DailyGoal[] = [];
  s.plan.forEach((p, i) => {
    const opts = BY_SCENE[p.scene].filter((g) => !g.ok || g.ok(s));
    const t = opts[(s.day + i) % opts.length];
    if (t && !out.some((g) => g.text === t.text)) out.push(fromTemplate(t, `${p.scene}${i}`, p.scene));
  });
  if (out.length < 4) out.push(fromTemplate(SOCIAL_GOAL, 'social', undefined));
  return out.slice(0, 4);
}

function fromTemplate(t: GoalTemplate, id: string, scene: SceneId | undefined): DailyGoal {
  return { id, text: t.text, icon: t.icon, kind: t.kind, actions: t.actions ?? [], target: t.target, progress: 0, done: false, reward: t.reward, scene };
}

function complete(s: GameState, g: DailyGoal): DailyGoal {
  g.done = true;
  g.progress = g.target;
  applyAttrs(s, g.reward);
  s.stars += 1;
  return g;
}

/** Returns goals completed by this action. */
export function goalsOnAction(s: GameState, actionId: string): DailyGoal[] {
  const done: DailyGoal[] = [];
  for (const g of s.dailyGoals) {
    if (g.done || g.kind !== 'action' || !g.actions.includes(actionId)) continue;
    g.progress += 1;
    if (g.progress >= g.target) done.push(complete(s, g));
  }
  return done;
}

export function goalsOnSocial(s: GameState, good: boolean): DailyGoal[] {
  if (!good) return [];
  const done: DailyGoal[] = [];
  for (const g of s.dailyGoals) {
    if (g.done || g.kind !== 'social') continue;
    g.progress += 1;
    if (g.progress >= g.target) done.push(complete(s, g));
  }
  return done;
}

/** "Stay in control" goals resolve when you leave the scene. */
export function goalsOnLeave(s: GameState, scene: SceneId): DailyGoal[] {
  const done: DailyGoal[] = [];
  for (const g of s.dailyGoals) {
    if (g.done || g.kind !== 'sober' || g.scene !== scene) continue;
    if (s.peakImpairment < 30) done.push(complete(s, g));
  }
  return done;
}

export interface LifeGoal {
  id: string;
  icon: string;
  text: string;
  /** 0..1 */
  progress(s: GameState): number;
}

const minAttr = (s: GameState) => Math.min(...(['physical', 'appearance', 'intelligence', 'eq'] as Attr[]).map((k) => s.player.attrs[k]), assetScore(s));
const friends = (s: GameState, min: number) => s.npcs.filter((n) => n.friendship >= min && n.vibe !== 'mentor').length;
const clean = (s: GameState) => !s.flags.some((f) => f === 'record' || f === 'addicted');

export const LIFE_GOALS: LifeGoal[] = [
  { id: 'friends3', icon: '👥', text: tr("Make 3 friends"), progress: (s) => friends(s, 30) / 3 },
  { id: 'bestie', icon: '💛', text: tr("Have a best friend"), progress: (s) => Math.max(0, ...s.npcs.map((n) => n.friendship)) / 70 },
  { id: 'gpa', icon: '🎓', text: tr("Get your GPA to 3.5"), progress: (s) => (s.education !== 'none' && s.gpa < 3.5 ? 0 : s.gpa / 3.5) },
  { id: 'invest', icon: '📈', text: tr("Start investing in an index fund"), progress: (s) => (s.holdings.index > 0 ? 1 : 0) },
  { id: 'save1k', icon: '💰', text: tr("Build a $1,000 net worth"), progress: (s) => netWorth(s) / 1000 },
  { id: 'lessons10', icon: '📓', text: tr("Learn 10 life lessons"), progress: (s) => s.lessons.length / 10 },
  { id: 'balanced50', icon: '⚖️', text: tr("Get all 5 attributes to 50"), progress: (s) => minAttr(s) / 50 },
  { id: 'clean21', icon: '🛡️', text: tr("Reach 21 with no record or addiction"), progress: (s) => (clean(s) ? Math.min(1, (s.player.age - 14) / 7) : 0) },
  { id: 'college', icon: '🏫', text: tr("Go to college or trade school"), progress: (s) => (s.education === 'college' || s.education === 'trade' ? 1 : 0) },
  { id: 'net100k', icon: '🏦', text: tr("Reach a $100k net worth"), progress: (s) => netWorth(s) / 100000 },
  { id: 'balanced70', icon: '🌟', text: tr("Get all 5 attributes to 70"), progress: (s) => minAttr(s) / 70 },
  { id: 'live80', icon: '🎂', text: tr("Live to 80"), progress: (s) => s.player.age / 80 },
];

/** Marks newly achieved life goals; returns them so the UI can celebrate. */
export function checkLifeGoals(s: GameState): LifeGoal[] {
  const fresh = LIFE_GOALS.filter((g) => !s.lifeGoalsDone.includes(g.id) && g.progress(s) >= 1);
  for (const g of fresh) {
    s.lifeGoalsDone.push(g.id);
    log(s, tr("🏆 Life goal: {text}", { text: g.text }), 'good');
    if (g.id === 'invest') unlock(s, 'compound');
  }
  return fresh;
}

/** The next unfinished life goals, closest to done first. */
export function nextLifeGoals(s: GameState, n = 3): LifeGoal[] {
  return LIFE_GOALS.filter((g) => !s.lifeGoalsDone.includes(g.id)).sort((a, b) => b.progress(s) - a.progress(s)).slice(0, n);
}
