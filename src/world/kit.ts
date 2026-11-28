import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SceneObject } from './scenes/types';

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function isCachedMaterial(m: THREE.Material): boolean {
  for (const c of matCache.values()) if (c === m) return true;
  return false;
}

export function mat(color: string | number, opts: { rough?: number; metal?: number; emissive?: string | number; ei?: number } = {}) {
  const key = `${color}|${opts.rough ?? 0.8}|${opts.metal ?? 0}|${opts.emissive ?? ''}|${opts.ei ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.8,
      metalness: opts.metal ?? 0,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.ei ?? 0,
    });
    matCache.set(key, m);
  }
  return m;
}

function shadowed<T extends THREE.Mesh>(m: T): T {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Rounded box with its bottom resting at y. */
export function box(w: number, h: number, d: number, color: string | number, x = 0, y = 0, z = 0, r = 0.06) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
  const m = shadowed(new THREE.Mesh(g, mat(color)));
  m.position.set(x, y + h / 2, z);
  return m;
}

export function cyl(rTop: number, rBot: number, h: number, color: string | number, x = 0, y = 0, z = 0, seg = 20) {
  const m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat(color)));
  m.position.set(x, y + h / 2, z);
  return m;
}

export function sphere(r: number, color: string | number, x = 0, y = 0, z = 0) {
  const m = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat(color)));
  m.position.set(x, y, z);
  return m;
}

/** Checker/tile floor with a soft border. */
export function floor(half: number, a: string, b: string, tile = 2) {
  const g = new THREE.Group();
  const n = Math.round((half * 2) / tile);
  const geo = new THREE.BoxGeometry(tile, 0.1, tile);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(geo, mat((i + j) % 2 ? a : b, { rough: 0.9 }));
      m.position.set(-half + tile / 2 + i * tile, -0.05, -half + tile / 2 + j * tile);
      m.receiveShadow = true;
      g.add(m);
    }
  return g;
}

export function grass(half: number, color = '#7cc576') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(half * 1.6, half * 1.7, 0.4, 48), mat(color, { rough: 1 }));
  m.position.y = -0.2;
  m.receiveShadow = true;
  return m;
}

/** Back walls only (north and west), the classic cutaway look so the camera always sees in. */
export function backWalls(half: number, color: string, h = 3.2, trim = '#ffffff') {
  const g = new THREE.Group();
  const t = 0.3;
  g.add(box(half * 2 + t, h, t, color, 0, 0, -half - t / 2, 0.04));
  g.add(box(t, h, half * 2, color, -half - t / 2, 0, 0, 0.04));
  g.add(box(half * 2 + t, 0.25, t + 0.04, trim, 0, 0, -half - t / 2, 0.03));
  g.add(box(t + 0.04, 0.25, half * 2, trim, -half - t / 2, 0, 0, 0.03));
  return g;
}

export function windowOn(wall: 'north' | 'west', half: number, at: number, w = 2.4, h = 1.4, frame = '#ffffff') {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#bfe6ff', { rough: 0.1, metal: 0.1, emissive: '#bfe6ff', ei: 0.35 }));
  g.add(glass);
  for (const [fw, fh, fx, fy] of [[w + 0.2, 0.12, 0, h / 2], [w + 0.2, 0.12, 0, -h / 2], [0.12, h, -w / 2, 0], [0.12, h, w / 2, 0], [0.08, h, 0, 0]] as const) {
    const f = box(fw, fh, 0.08, frame, fx, fy - fh / 2, 0.02, 0.02);
    g.add(f);
  }
  if (wall === 'north') g.position.set(at, 1.8, -half + 0.01);
  else {
    g.rotation.y = Math.PI / 2;
    g.position.set(-half + 0.01, 1.8, at);
  }
  return g;
}

export function rug(w: number, d: number, color: string, x = 0, z = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, 0.04, d, 2, 0.02), mat(color, { rough: 1 }));
  m.position.set(x, 0.02, z);
  m.receiveShadow = true;
  return m;
}

export function plant(x: number, z: number, s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.28 * s, 0.22 * s, 0.45 * s, '#c97b4a'));
  for (let i = 0; i < 5; i++) {
    const leaf = sphere(0.28 * s, i % 2 ? '#4caf6a' : '#3d9a5c', Math.cos(i * 1.3) * 0.18 * s, 0.7 * s + (i % 3) * 0.15 * s, Math.sin(i * 1.3) * 0.18 * s);
    leaf.scale.y = 1.3;
    g.add(leaf);
  }
  g.position.set(x, 0, z);
  return g;
}

export function tree(x: number, z: number, s = 1, leaf = '#59b36b') {
  const g = new THREE.Group();
  g.add(cyl(0.18 * s, 0.25 * s, 1.4 * s, '#8a5a3b'));
  g.add(sphere(1.0 * s, leaf, 0, 2.0 * s, 0));
  g.add(sphere(0.75 * s, leaf, 0.5 * s, 2.6 * s, 0.2 * s));
  g.add(sphere(0.7 * s, leaf, -0.45 * s, 2.5 * s, -0.25 * s));
  g.position.set(x, 0, z);
  return g;
}

export function lamp(x: number, z: number, color = '#ffe2a8', h = 1.6) {
  const g = new THREE.Group();
  g.add(cyl(0.2, 0.25, 0.08, '#444'));
  g.add(cyl(0.04, 0.04, h, '#444'));
  const shade = cyl(0.22, 0.35, 0.4, color, 0, h - 0.1, 0);
  (shade.material as THREE.MeshStandardMaterial) = mat(color, { emissive: color, ei: 0.8 });
  g.add(shade);
  const light = new THREE.PointLight(color, 3, 7, 1.6);
  light.position.set(0, h, 0);
  g.add(light);
  g.position.set(x, 0, z);
  return g;
}

/**
 * Wrap a mesh as a clickable scene object. `use` defaults to just in front (+z) of the footprint
 * and the avatar faces the object's center.
 */
export function obj(
  id: string,
  label: string,
  actions: string[],
  mesh: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  use?: [number, number],
): SceneObject {
  mesh.position.x = x;
  mesh.position.z = z;
  mesh.userData.objectId = id;
  const u = use ?? [x, z + d / 2 + 0.6];
  return {
    id,
    label,
    actions,
    mesh,
    footprint: { x, z, w, d },
    use: new THREE.Vector3(u[0], 0, u[1]),
    face: new THREE.Vector3(x, 0, z),
  };
}

export function group(...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  return g;
}
