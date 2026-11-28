import { ADULT_EVENTS } from './adult';
import { TEEN_EVENTS } from './teen';
import type { GameEvent } from './types';

export const EVENTS: GameEvent[] = [...TEEN_EVENTS, ...ADULT_EVENTS];

export const EVENT_BY_ID: Record<string, GameEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
