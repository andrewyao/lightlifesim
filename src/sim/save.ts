import type { GameState } from './types';

const KEY = 'lifesim.save.v1';

export function save(s: GameState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or disabled: the game still runs */
  }
}

export function load(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s.version === 1 && s.alive ? s : null;
  } catch {
    return null;
  }
}

export function clearSave() {
  localStorage.removeItem(KEY);
}
