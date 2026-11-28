import { tr } from './index';
import type { Attr, Education, Look, SceneId, Slot, Vibe } from '../sim/types';

/** Place name used inside sentences ("at the gym"). */
export const sceneLabel = (s: SceneId): string =>
  ({ home: tr('home'), school: tr('school'), library: tr('the library'), gym: tr('the gym'), park: tr('the park'), mall: tr('the mall'), work: tr('the café'), party: tr('the party'), pub: tr('the bar'), church: tr('church') })[s];

export const attrLabel = (a: Attr): string => ({ physical: tr('Physical'), appearance: tr('Appearance'), intelligence: tr('Intelligence'), eq: tr('EQ') })[a];

/** Display names for ids that are shown to the player. */
export const vibeLabel = (v: Vibe): string =>
  ({ studious: tr('studious'), sporty: tr('sporty'), party: tr('party-lover'), kind: tr('kind'), popular: tr('popular'), troubled: tr('troubled'), mentor: tr('mentor') })[v];

export const slotLabel = (s: Slot): string => ({ morning: tr('Morning'), afternoon: tr('Afternoon'), evening: tr('Evening'), night: tr('Night') })[s];

export const educationLabel = (e: Education): string =>
  ({ none: tr('High school'), highschool: tr('High school diploma'), trade: tr('Trade school'), college: tr('College') })[e];

export const hairStyleLabel = (h: Look['hairStyle']): string =>
  ({ short: tr('Short'), long: tr('Long'), bun: tr('Bun'), curly: tr('Curly'), buzz: tr('Buzz') })[h];
