import type { Attr, Attributes, Flag, GameState, Needs, Npc, SceneId, Vibe } from '../types';

export interface Outcome {
  text: string;
  attrs?: Partial<Attributes>;
  needs?: Partial<Needs>;
  money?: number;
  impairment?: number;
  addFlags?: Flag[];
  removeFlags?: Flag[];
  /** change friendship with the event's actor NPC */
  friendship?: number;
  romance?: number;
  /** id from LESSONS */
  lesson?: string;
  tone?: 'good' | 'bad' | 'neutral';
  /** ends the current scene immediately */
  leave?: boolean;
  death?: string;
  /** chain a follow-up event id immediately */
  next?: string;
}

export interface EventCtx {
  s: GameState;
  /** 0..1 seeded random */
  r(): number;
  /** attribute check, harder when impaired or in a bad mood */
  check(attr: Attr, difficulty: number): boolean;
  /** probability a "bad thing" happens, shaved by EQ, raised by impairment */
  bad(base: number): boolean;
  actor?: Npc;
  actorName: string;
}

export interface Choice {
  label: string;
  /** used by the impairment UI: risky choices grow and get auto-picked when the timer runs out */
  tone: 'safe' | 'risky' | 'neutral';
  /** only shown when the player meets these attribute minimums; shown with an "EQ 50" badge */
  gate?: Partial<Record<Attr, number>>;
  resolve(ctx: EventCtx): Outcome;
}

export interface GameEvent {
  id: string;
  title: string;
  icon: string;
  scenes: SceneId[];
  /** 'random' rolls during the scene; 'action:x' fires after action x finishes */
  trigger: 'random' | `action:${string}`;
  minAge?: number;
  maxAge?: number;
  once?: boolean;
  /** relative weight among eligible events, default 1 */
  weight?: number;
  /** pick an NPC present in the scene with one of these vibes as the actor */
  actorVibe?: Vibe[];
  when?(s: GameState): boolean;
  text(ctx: EventCtx): string;
  choices: Choice[];
}
