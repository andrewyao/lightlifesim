import { applyAttrs, applyNeeds, attractiveness, clamp } from './attributes';
import { log, unlock } from './life';
import { rng } from './rng';
import type { GameState, Npc } from './types';

export interface SocialAction {
  id: string;
  label: string;
  icon: string;
  minutes: number;
  gateEq?: number;
  ok?: (s: GameState, n: Npc) => boolean;
}

const sameLifeStage = (s: GameState, n: Npc) => (s.player.age < 18) === (n.age < 18) && n.vibe !== 'mentor';

export const SOCIAL: SocialAction[] = [
  { id: 'talk', label: 'Chat', icon: '💬', minutes: 15 },
  { id: 'joke', label: 'Tell a joke', icon: '😂', minutes: 10 },
  { id: 'compliment', label: 'Compliment', icon: '🌟', minutes: 5 },
  { id: 'deepTalk', label: 'Ask how they’re really doing', icon: '👂', minutes: 25, gateEq: 45 },
  { id: 'invite', label: 'Invite to hang out', icon: '📅', minutes: 5, ok: (_s, n) => n.friendship >= 20 && n.vibe !== 'mentor' },
  { id: 'advice', label: 'Ask for advice', icon: '🧭', minutes: 15, ok: (_s, n) => n.vibe === 'mentor' },
  { id: 'flirt', label: 'Flirt', icon: '😉', minutes: 10, ok: (s, n) => n.gender !== s.player.gender && sameLifeStage(s, n) && n.friendship >= 15 },
  { id: 'askOut', label: 'Ask on a date', icon: '💐', minutes: 10, ok: (s, n) => n.gender !== s.player.gender && sameLifeStage(s, n) && n.romance >= 40 && !n.dating },
  { id: 'insult', label: 'Make fun of them', icon: '😈', minutes: 5 },
];

export function socialOptions(s: GameState, n: Npc): SocialAction[] {
  return SOCIAL.filter((a) => (a.gateEq === undefined || s.player.attrs.eq >= a.gateEq) && (!a.ok || a.ok(s, n)));
}

/** Does the interaction land? EQ, mood and the NPC's own EQ all help. */
function lands(s: GameState, n: Npc, difficulty: number): boolean {
  const p = (s.player.attrs.eq * 0.6 + n.attrs.eq * 0.2 + s.needs.social * 0.2 - s.impairment * 0.4 - difficulty) / 40 + 0.55;
  return rng(s) < clamp(p, 0.08, 0.95);
}

export interface SocialResult {
  text: string;
  good: boolean;
  lesson?: string;
}

export function doSocial(s: GameState, n: Npc, id: string): SocialResult {
  const first = n.friendship === 0 && !n.metToday;
  n.metToday = true;
  const bump = (d: number) => (n.friendship = clamp(n.friendship + d * (1 + s.player.attrs.eq / 100), -100, 100));
  applyNeeds(s, { social: 12, fun: 3 });
  const say = (text: string, good: boolean, lesson?: string): SocialResult => {
    if (lesson) unlock(s, lesson);
    return { text, good, lesson };
  };
  switch (id) {
    case 'talk':
      if (lands(s, n, 10)) {
        bump(first ? 8 : 5);
        applyAttrs(s, { eq: 0.4 });
        return say(first ? `You and ${n.name} hit it off.` : `Nice chat with ${n.name}.`, true);
      }
      bump(1);
      return say(`${n.name} seems distracted.`, false);
    case 'joke':
      if (lands(s, n, 25)) {
        bump(7);
        applyNeeds(s, { fun: 8 });
        return say(`${n.name} cracks up!`, true);
      }
      bump(-3);
      return say(`The joke falls flat. Awkward.`, false);
    case 'compliment':
      if (lands(s, n, 15)) {
        bump(5);
        n.romance = clamp(n.romance + 3);
        return say(`${n.name} smiles. "Thanks, that made my day."`, true, 'kindness');
      }
      bump(1);
      return say(`${n.name} shrugs it off.`, false);
    case 'deepTalk':
      bump(12);
      applyAttrs(s, { eq: 1.2 });
      if (n.vibe === 'troubled') return say(`${n.name} opens up about things at home. Just listening means a lot.`, true, 'listening');
      return say(`${n.name} opens up. You understand each other better now.`, true, 'listening');
    case 'invite': {
      const scene = n.vibe === 'sporty' ? 'gym' : n.vibe === 'studious' ? 'library' : n.vibe === 'party' || n.vibe === 'troubled' ? 'party' : n.vibe === 'popular' ? 'mall' : 'park';
      s.invitations.push({ npc: n.id, scene });
      bump(3);
      return say(`${n.name} is in! Look for the invite in your plans — parties only happen on weekend nights.`, true, n.vibe === 'troubled' || n.vibe === 'party' ? 'peer' : undefined);
    }
    case 'advice':
      bump(4);
      applyAttrs(s, { eq: 0.5, intelligence: 0.3 });
      return say(mentorTip(s), true);
    case 'flirt': {
      const p = (attractiveness(s.player) - attractiveness(n) * 0.6 + s.player.attrs.eq * 0.3) / 100 + 0.35;
      if (rng(s) < clamp(p, 0.1, 0.9)) {
        n.romance = clamp(n.romance + 12);
        bump(3);
        return say(`${n.name} blushes and flirts back.`, true);
      }
      n.romance = clamp(n.romance - 4);
      return say(`${n.name} isn’t feeling it. That’s okay — respect it.`, false, 'consent');
    }
    case 'askOut':
      if (rng(s) < n.romance / 100 + s.player.attrs.eq / 300) {
        n.dating = true;
        n.romance = clamp(n.romance + 15);
        log(s, `Started dating ${n.name}.`, 'good');
        return say(`${n.name} says yes! You’re officially dating.`, true);
      }
      n.romance = clamp(n.romance - 10);
      return say(`${n.name} says they just want to be friends. Rejection stings, but you handled it well.`, false, 'consent');
    case 'insult':
      bump(-20);
      applyAttrs(s, { eq: -1.5 });
      return say(`${n.name} looks hurt. A few people saw that.`, false, 'bullying');
  }
  return say('…', false);
}

/** Pattern-based mentor advice: the first rule that matches wins. */
export function mentorTip(s: GameState): string {
  const a = s.player.attrs;
  const friends = s.npcs.filter((n) => n.friendship >= 30);
  const risky = friends.filter((n) => n.vibe === 'party' || n.vibe === 'troubled');
  if (s.sleepDebt >= 2) return '“You look wiped. Sleep is when your brain files away what you learned. Protect it.”';
  if (s.flags.includes('vapes') || s.flags.includes('addicted')) return '“I’ve seen that habit eat people’s money and lungs. The school counselor can help you quit — no judgment.”';
  if (risky.length >= 2 && risky.length >= friends.length / 2) return '“Look at who you spend time with. In five years you’ll be a lot like them. Is that who you want to be?”';
  if (friends.length === 0) return '“Nobody makes it alone. Say hi to someone new this week — ask about them, then listen.”';
  if (s.money > 300 && s.holdings.index === 0 && s.holdings.savings === 0) return '“Cash sitting around doesn’t grow. Put some in savings or an index fund — your 60-year-old self will thank you.”';
  if (a.physical < 35) return '“Move your body a little every day. It’s the cheapest life insurance there is.”';
  if (a.intelligence < 35) return '“Grades open doors. Thirty focused minutes at the library beats three hours half-scrolling.”';
  if (a.eq < 35) return '“Next time you talk to someone, ask two questions before you talk about yourself.”';
  const lowest = (Object.entries(a) as [string, number][]).sort((x, y) => x[1] - y[1])[0][0];
  return `“You’re doing well. Your weakest area is ${lowest === 'eq' ? 'EQ' : lowest}. Balance beats being great at one thing.”`;
}
