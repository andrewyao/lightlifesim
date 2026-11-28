import { tr } from '../i18n';
import type { Attr, Attributes, GameState, Needs } from './types';

/** An interaction offered by a scene object. Need/attr deltas are totals over the whole action. */
export interface ActionDef {
  id: string;
  label: string;
  icon: string;
  minutes: number;
  needs?: Partial<Needs>;
  attrs?: Partial<Attributes>;
  money?: number;
  impairment?: number;
  minAge?: number;
  gate?: Partial<Record<Attr, number>>;
  /** fires event pools tagged `action:<id>` when finished */
  triggers?: boolean;
  requiresItem?: string;
}

const A = (d: ActionDef) => d;

export const ACTIONS: Record<string, ActionDef> = Object.fromEntries(
  [
    A({ id: 'nap', label: tr("Nap"), icon: '😴', minutes: 40, needs: { energy: 30, fun: -3 } }),
    A({ id: 'eat', label: tr("Eat a meal"), icon: '🍝', minutes: 20, needs: { hunger: 45, energy: 3 }, attrs: { physical: 0.2 } }),
    A({ id: 'junk', label: tr("Eat junk food"), icon: '🍟', minutes: 10, needs: { hunger: 35, fun: 8 }, attrs: { physical: -0.4 } }),
    A({ id: 'shower', label: tr("Shower"), icon: '🚿', minutes: 15, needs: { hygiene: 60, energy: 4 }, attrs: { appearance: 0.2 } }),
    A({ id: 'groom', label: tr("Get ready"), icon: '💇', minutes: 15, needs: { hygiene: 15 }, attrs: { appearance: 0.6 } }),
    A({ id: 'practiceSpeech', label: tr("Practice a speech"), icon: '🎤', minutes: 20, needs: { energy: -5, fun: -2 }, attrs: { eq: 0.8, intelligence: 0.2 }, gate: { eq: 20 } }),
    A({ id: 'homework', label: tr("Do homework"), icon: '📚', minutes: 30, needs: { energy: -8, fun: -10 }, attrs: { intelligence: 1.6 } }),
    A({ id: 'read', label: tr("Read a book"), icon: '📖', minutes: 30, needs: { energy: -4, fun: 4 }, attrs: { intelligence: 1.2, eq: 0.3 } }),
    A({ id: 'scroll', label: tr("Scroll social media"), icon: '📱', minutes: 30, needs: { fun: 12, social: 4, energy: -4 }, attrs: { intelligence: -0.4 }, triggers: true }),
    A({ id: 'videoGames', label: tr("Play video games"), icon: '🎮', minutes: 30, needs: { fun: 30, energy: -6, social: 3 }, attrs: { intelligence: 0.1 } }),
    A({ id: 'onlineCourse', label: tr("Take an online course"), icon: '💻', minutes: 35, needs: { energy: -8, fun: -6 }, attrs: { intelligence: 2 }, gate: { intelligence: 35 } }),
    A({ id: 'watchTv', label: tr("Watch TV"), icon: '📺', minutes: 30, needs: { fun: 20, energy: 4 }, attrs: { physical: -0.2 } }),
    A({ id: 'callFamily', label: tr("Call family"), icon: '☎️', minutes: 15, needs: { social: 20, fun: 4 }, attrs: { eq: 0.5 } }),
    A({ id: 'workout', label: tr("Work out"), icon: '🏋️', minutes: 30, needs: { energy: -15, hygiene: -20, fun: 6 }, attrs: { physical: 1.8, appearance: 0.5 } }),
    A({ id: 'treadmill', label: tr("Run on treadmill"), icon: '🏃', minutes: 20, needs: { energy: -12, hygiene: -15, fun: 4 }, attrs: { physical: 1.4 } }),
    A({ id: 'yoga', label: tr("Yoga & stretch"), icon: '🧘', minutes: 20, needs: { energy: -3, fun: 6 }, attrs: { physical: 0.7, eq: 0.4 } }),
    A({ id: 'basketball', label: tr("Shoot hoops"), icon: '🏀', minutes: 30, needs: { energy: -12, fun: 18, social: 8, hygiene: -15 }, attrs: { physical: 1.2, eq: 0.2 } }),
    A({ id: 'attendClass', label: tr("Pay attention in class"), icon: '✏️', minutes: 40, needs: { energy: -6, fun: -6, social: 4 }, attrs: { intelligence: 1.8 } }),
    A({ id: 'askQuestion', label: tr("Ask the teacher a question"), icon: '🙋', minutes: 15, needs: { social: 3 }, attrs: { intelligence: 0.8, eq: 0.3 } }),
    A({ id: 'goofOff', label: tr("Goof off with classmates"), icon: '🤪', minutes: 20, needs: { fun: 18, social: 12 }, attrs: { intelligence: -0.6, eq: 0.2 }, triggers: true }),
    A({ id: 'takeTest', label: tr("Take the test"), icon: '📝', minutes: 35, needs: { energy: -10, fun: -8 }, triggers: true }),
    A({ id: 'locker', label: tr("Hang by the lockers"), icon: '🚪', minutes: 10, needs: { social: 10 }, triggers: true }),
    A({ id: 'study', label: tr("Study quietly"), icon: '🤓', minutes: 35, needs: { energy: -8, fun: -6 }, attrs: { intelligence: 2.2 } }),
    A({ id: 'studyGroup', label: tr("Join a study group"), icon: '👥', minutes: 35, needs: { energy: -6, social: 15 }, attrs: { intelligence: 1.5, eq: 0.6 } }),
    A({ id: 'researchMoney', label: tr("Read about investing"), icon: '📈', minutes: 20, needs: { energy: -4 }, attrs: { intelligence: 0.8 }, triggers: true }),
    A({ id: 'jog', label: tr("Go for a jog"), icon: '👟', minutes: 20, needs: { energy: -10, fun: 8, hygiene: -12 }, attrs: { physical: 1.3 } }),
    A({ id: 'sitBench', label: tr("Relax on the bench"), icon: '🪑', minutes: 15, needs: { energy: 8, fun: 6 }, triggers: true }),
    A({ id: 'volunteer', label: tr("Volunteer clean-up"), icon: '🧹', minutes: 30, needs: { energy: -10, social: 10, fun: 4 }, attrs: { eq: 1.4 } }),
    A({ id: 'feedDucks', label: tr("Feed the ducks"), icon: '🦆', minutes: 10, needs: { fun: 10 }, attrs: { eq: 0.2 } }),
    A({ id: 'buyClothes', label: tr("Buy a new outfit ($80)"), icon: '👕', minutes: 20, money: -80, needs: { fun: 15 }, attrs: { appearance: 2.5 }, triggers: true }),
    A({ id: 'browse', label: tr("Window shop"), icon: '👀', minutes: 15, needs: { fun: 8, social: 4 }, triggers: true }),
    A({ id: 'foodCourt', label: tr("Grab food ($10)"), icon: '🌮', minutes: 20, money: -10, needs: { hunger: 40, social: 6 } }),
    A({ id: 'haircut', label: tr("Get a haircut ($35)"), icon: '✂️', minutes: 20, money: -35, attrs: { appearance: 2 } }),
    A({ id: 'shift', label: tr("Work a shift"), icon: '💼', minutes: 65, needs: { energy: -15, fun: -8, social: 6 }, attrs: { eq: 0.3 }, triggers: true }),
    A({ id: 'helpCustomer', label: tr("Help a customer"), icon: '🤝', minutes: 20, needs: { energy: -5, social: 6 }, attrs: { eq: 0.8 } }),
    A({ id: 'askRaise', label: tr("Ask for a raise"), icon: '💰', minutes: 10, triggers: true, gate: { eq: 30 } }),
    A({ id: 'dance', label: tr("Dance"), icon: '💃', minutes: 20, needs: { fun: 25, social: 12, energy: -10, hygiene: -8 }, attrs: { eq: 0.3, physical: 0.3 } }),
    A({ id: 'mingle', label: tr("Mingle"), icon: '🗣️', minutes: 20, needs: { social: 20, fun: 8 }, attrs: { eq: 0.5 }, triggers: true }),
    A({ id: 'drink', label: tr("Have a drink"), icon: '🍺', minutes: 10, minAge: 13, needs: { fun: 14, social: 6 }, impairment: 22, attrs: { physical: -0.3 }, triggers: true }),
    A({ id: 'soda', label: tr("Grab a soda"), icon: '🥤', minutes: 10, needs: { fun: 4, hunger: 6 } }),
    A({ id: 'snacks', label: tr("Eat snacks"), icon: '🍕', minutes: 10, needs: { hunger: 30, fun: 4 } }),
    A({ id: 'restroom', label: tr("Use the restroom"), icon: '🚻', minutes: 10, needs: { hygiene: 25 }, triggers: true }),
    A({ id: 'gameDarts', label: tr("Play darts"), icon: '🎯', minutes: 20, needs: { fun: 18, social: 8 }, attrs: { eq: 0.2 }, triggers: true }),
    A({ id: 'leaveDrink', label: tr("Set your drink down & dance"), icon: '🍸', minutes: 15, needs: { fun: 18 }, triggers: true, minAge: 13 }),
    A({ id: 'callRide', label: tr("Call a safe ride home"), icon: '🚕', minutes: 10, money: -15, needs: { energy: 2 } }),
    A({ id: 'reflect', label: tr('Quiet reflection'), icon: '🕯️', minutes: 20, needs: { energy: 6, fun: 5 }, attrs: { eq: 0.6 }, triggers: true }),
    A({ id: 'sing', label: tr('Sing with the choir'), icon: '🎶', minutes: 30, needs: { fun: 15, social: 10 }, attrs: { eq: 0.5 } }),
    A({ id: 'serveMeals', label: tr('Serve community meals'), icon: '🍲', minutes: 35, needs: { energy: -10, social: 15 }, attrs: { eq: 1.6 }, triggers: true }),
    A({ id: 'donate', label: tr('Donate $20 to the food drive'), icon: '🥫', minutes: 10, money: -20, attrs: { eq: 0.8 }, triggers: true }),
    A({ id: 'mentorKids', label: tr('Help with the kids’ program'), icon: '🧸', minutes: 30, needs: { energy: -8, fun: 8 }, attrs: { eq: 1, intelligence: 0.4 }, triggers: true }),
    A({ id: 'visitElders', label: tr('Visit with the seniors'), icon: '👵', minutes: 25, needs: { social: 12 }, attrs: { eq: 1 }, triggers: true }),
    A({ id: 'water', label: tr("Drink water"), icon: '💧', minutes: 10, impairment: -8, needs: { hunger: 2 } }),
  ].map((a) => [a.id, a]),
);

export function canDo(s: GameState, a: ActionDef): boolean {
  if (a.minAge !== undefined && s.player.age < a.minAge) return false;
  if (a.money !== undefined && a.money < 0 && s.money < -a.money) return false;
  if (a.requiresItem && !s.ownedItems.includes(a.requiresItem)) return false;
  if (a.gate) for (const [k, v] of Object.entries(a.gate)) if (s.player.attrs[k as Attr] < (v ?? 0)) return false;
  return true;
}

/** Furniture for Buy mode; each grants an action or boosts one at home. */
export interface Item {
  id: string;
  label: string;
  price: number;
  icon: string;
  blurb: string;
}

export const ITEMS: Item[] = [
  { id: 'bookshelf', label: tr("Bookshelf"), price: 120, icon: '📚', blurb: tr("Read books at home (+Intelligence).") },
  { id: 'treadmill', label: tr("Treadmill"), price: 450, icon: '🏃', blurb: tr("Run at home (+Physical).") },
  { id: 'computer', label: tr("Computer"), price: 700, icon: '💻', blurb: tr("Online courses (+Intelligence) & games.") },
  { id: 'comfyBed', label: tr("Comfy Bed"), price: 600, icon: '🛏️', blurb: tr("Sleep restores more energy.") },
  { id: 'mirror', label: tr("Mirror"), price: 80, icon: '🪞', blurb: tr("Practice speeches (+EQ), get ready (+Appearance).") },
  { id: 'tv', label: tr("Big TV"), price: 500, icon: '📺', blurb: tr("Fun… but it makes you lazy.") },
];
