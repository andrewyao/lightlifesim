import { ITEMS } from './actions';
import { log, unlock } from './life';
import type { GameState, Holdings } from './types';

export type Account = 'savings' | 'index' | 'crypto';

export const ACCOUNTS: { id: Account; label: string; icon: string; blurb: string }[] = [
  { id: 'savings', label: 'Savings account', icon: '🏦', blurb: '~3%/yr, never drops.' },
  { id: 'index', label: 'Index fund', icon: '📈', blurb: '~7%/yr long-run, bumpy short-term.' },
  { id: 'crypto', label: 'Meme coin', icon: '🪙', blurb: 'Could 10× or go to zero.' },
];

export function invest(s: GameState, acct: Account, amount: number): boolean {
  if (amount <= 0 || s.money < amount) return false;
  s.money -= amount;
  s.holdings[acct] += amount;
  if (acct === 'crypto') unlock(s, 'speculation');
  return true;
}

export function withdraw(s: GameState, acct: Account, amount: number): boolean {
  const take = Math.min(amount, s.holdings[acct]);
  if (take <= 0) return false;
  s.holdings[acct] -= take;
  s.money += take;
  return true;
}

/** Pay from cash first, then savings. Returns false (and charges nothing) if both together fall short. */
export function spend(s: GameState, amount: number): boolean {
  if (s.money + s.holdings.savings < amount) return false;
  const fromCash = Math.min(s.money, amount);
  s.money -= fromCash;
  s.holdings.savings -= amount - fromCash;
  return true;
}

export function payDebt(s: GameState): boolean {
  const pay = Math.min(s.money, s.holdings.debt);
  if (pay <= 0) return false;
  s.money -= pay;
  s.holdings.debt -= pay;
  if (s.holdings.debt < 1) s.flags = s.flags.filter((f) => f !== 'creditCard');
  return true;
}

export const BIG_BUYS: { id: keyof Holdings; label: string; icon: string; price: number; value: number; minAge: number; blurb: string }[] = [
  { id: 'car', label: 'Used car', icon: '🚗', price: 9000, value: 9000, minAge: 16, blurb: 'Loses ~15% value a year.' },
  { id: 'house', label: 'House (20% down)', icon: '🏡', price: 60000, value: 300000, minAge: 21, blurb: 'Appreciates ~4%/yr, cuts rent. $240k mortgage.' },
];

export function bigBuy(s: GameState, id: keyof Holdings): boolean {
  const b = BIG_BUYS.find((x) => x.id === id);
  if (!b || s.money < b.price || s.player.age < b.minAge || s.holdings[id] > 0) return false;
  s.money -= b.price;
  s.holdings[id] += b.value;
  if (id === 'house') s.holdings.debt += b.value - b.price;
  log(s, `Bought a ${b.label.toLowerCase()}.`, 'good');
  return true;
}

export function buyItem(s: GameState, id: string): boolean {
  const it = ITEMS.find((i) => i.id === id);
  if (!it || s.ownedItems.includes(id) || s.money < it.price) return false;
  s.money -= it.price;
  s.ownedItems.push(id);
  log(s, `Bought a ${it.label.toLowerCase()} for home.`, 'neutral');
  if (s.money < 50) unlock(s, 'impulse');
  return true;
}
