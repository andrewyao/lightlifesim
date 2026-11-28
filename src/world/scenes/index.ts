import type { SceneId } from '../../sim/types';
import { buildChurch } from './church';
import { buildGym } from './gym';
import { buildHome } from './home';
import { buildLibrary } from './library';
import { buildMall } from './mall';
import { buildPark } from './park';
import { buildParty } from './party';
import { buildPub } from './pub';
import { buildSchool } from './school';
import type { SceneBuilder } from './types';
import { buildWork } from './work';

export const SCENES: Record<SceneId, SceneBuilder> = {
  home: buildHome,
  school: buildSchool,
  library: buildLibrary,
  gym: buildGym,
  park: buildPark,
  mall: buildMall,
  work: buildWork,
  party: buildParty,
  pub: buildPub,
  church: buildChurch,
};
