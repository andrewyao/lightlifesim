import type * as THREE from 'three';
import type { SceneId, Vibe } from '../../sim/types';

export interface SceneObject {
  id: string;
  label: string;
  /** ids from ACTIONS */
  actions: string[];
  /** clickable mesh root; picking walks up parents to find it */
  mesh: THREE.Object3D;
  /** blocked rectangle on the floor, centered at (x, z) */
  footprint: { x: number; z: number; w: number; d: number };
  /** where the avatar stands to use it */
  use: THREE.Vector3;
  /** where the avatar faces while using it */
  face: THREE.Vector3;
}

export type Lighting = 'day' | 'indoor' | 'evening' | 'night' | 'club';

export interface BuiltScene {
  id: SceneId;
  title: string;
  root: THREE.Group;
  objects: SceneObject[];
  /** half extent of the square floor; the walkable area is [-half, half] on x and z */
  half: number;
  spawn: THREE.Vector3;
  /** spots NPCs idle around */
  npcSpots: THREE.Vector3[];
  lighting: Lighting;
  /** which NPC vibes tend to show up here */
  crowd: Vibe[];
  /** called every frame for ambient animation (disco lights, ducks) */
  update?(t: number): void;
}

export interface SceneBuildCtx {
  ownedItems: string[];
  age: number;
}

export type SceneBuilder = (ctx: SceneBuildCtx) => BuiltScene;
