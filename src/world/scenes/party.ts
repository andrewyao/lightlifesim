import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

const NEON = ['#ff2e88', '#2ef2ff', '#b14bff', '#ffe03a'];

function cup(color: string, x: number, y: number, z: number) {
  return cyl(0.07, 0.05, 0.16, color, x, y, z, 10);
}

export const buildParty: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#5a4a6e', '#4e3f61', 2), backWalls(half, '#3b2f5c', 3.2, '#ff2e88'));
  root.add(windowOn('north', half, -5.6, 1.8, 1.2, '#2a2140'), windowOn('west', half, -1, 1.8, 1.2, '#2a2140'));
  root.add(rug(4.2, 3, '#ff8fab', -4.4, 2.6), plant(-7.2, -7.2, 0.9), plant(7.3, 3.2, 0.8));

  // string lights along the top of both back walls
  for (let i = 0; i < 10; i++) {
    root.add(sphere(0.07, NEON[i % 4], -7.2 + i * 1.6, 2.9, -half + 0.12));
    root.add(sphere(0.07, NEON[(i + 2) % 4], -half + 0.12, 2.9, -7.2 + i * 1.6));
  }
  // posters
  root.add(box(1.0, 1.3, 0.05, '#2ef2ff', 2.2, 1.2, -half + 0.03), box(0.05, 1.2, 0.9, '#ffe03a', -half + 0.03, 1.2, 2.6));

  const objects: SceneObject[] = [];

  // dance floor of glowing tiles, each with its own material so update() can cycle colors
  const tiles: THREE.MeshStandardMaterial[] = [];
  const dance = new THREE.Group();
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const m = new THREE.MeshStandardMaterial({ color: '#222', emissive: NEON[(i + j) % 4], emissiveIntensity: 0.6, roughness: 0.4 });
      tiles.push(m);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.96), m);
      t.position.set(i - 1.5, 0.025, j - 1.5);
      t.receiveShadow = true;
      dance.add(t);
    }

  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: '#f0f0f0', metalness: 1, roughness: 0.15, flatShading: true }));
  ball.position.set(2.5, 2.7, -1);
  root.add(ball, cyl(0.01, 0.01, 0.5, '#888', 2.5, 2.95, -1, 4));

  const spots = NEON.slice(0, 3).map((c) => {
    const l = new THREE.PointLight(c, 6, 7, 1.6);
    root.add(l);
    return l;
  });

  const dj = group(
    box(1.6, 0.9, 0.6, '#1f1a2e'),
    box(0.5, 0.05, 0.4, '#333', -0.4, 0.9, 0),
    box(0.5, 0.05, 0.4, '#333', 0.4, 0.9, 0),
    cyl(0.16, 0.16, 0.03, '#111', -0.4, 0.95, 0, 16),
    cyl(0.16, 0.16, 0.03, '#111', 0.4, 0.95, 0, 16),
    box(0.55, 1.2, 0.5, '#111', -1.2, 0, 0),
    box(0.55, 1.2, 0.5, '#111', 1.2, 0, 0),
    cyl(0.18, 0.18, 0.04, '#555', -1.2, 0.6, 0.25, 14),
    cyl(0.18, 0.18, 0.04, '#555', 1.2, 0.6, 0.25, 14),
  );
  for (const i of [7, 8]) dj.children[i].rotation.x = Math.PI / 2;
  dance.position.z = 3.1;
  dj.add(dance);
  objects.push(obj('danceFloor', tr("Dance Floor"), ['dance'], dj, 2.5, -4.1, 3.0, 0.6, [2.5, -1.5]));

  const couch = group(
    box(2.8, 0.5, 1.0, '#ff5d8f'),
    box(2.8, 0.7, 0.3, '#e0457a', 0, 0.3, -0.4),
    box(0.3, 0.75, 1.0, '#e0457a', -1.3, 0, 0),
    box(0.3, 0.75, 1.0, '#e0457a', 1.3, 0, 0),
    box(0.55, 0.15, 0.5, '#2ef2ff', -0.6, 0.5, 0.05),
    box(0.55, 0.15, 0.5, '#ffe03a', 0.6, 0.5, 0.05),
  );
  objects.push(obj('couch', tr("Couch"), ['mingle'], couch, -4.4, 1.6, 2.8, 1.0, [-4.4, 2.8]));

  const drinks = group(
    box(2.2, 0.08, 0.8, '#d8c3a5', 0, 0.75, 0),
    box(2.1, 0.72, 0.06, '#9a8c98', 0, 0.03, 0.3),
    box(0.06, 0.75, 0.7, '#9a8c98', -1.0, 0, 0),
    box(0.06, 0.75, 0.7, '#9a8c98', 1.0, 0, 0),
    cyl(0.12, 0.12, 0.4, '#2e7d32', 0.75, 0.83, -0.15, 10),
    cyl(0.12, 0.12, 0.4, '#1565c0', 0.45, 0.83, -0.2, 10),
    box(0.45, 0.35, 0.35, '#4fc3f7', -0.75, 0.83, -0.15),
  );
  for (let i = 0; i < 6; i++) drinks.add(cup('#e63946', -0.35 + (i % 3) * 0.22, 0.83, (i < 3 ? 0.1 : -0.12)));
  objects.push(obj('drinks', tr("Drinks Table"), ['drink', 'soda', 'leaveDrink'], drinks, -3.6, -7.2, 2.2, 0.8, [-3.6, -6.2]));

  const snacks = group(
    box(2.0, 0.08, 0.8, '#ffe8d6', 0, 0.75, 0),
    box(0.06, 0.75, 0.7, '#a0816c', -0.9, 0, 0),
    box(0.06, 0.75, 0.7, '#a0816c', 0.9, 0, 0),
    cyl(0.25, 0.18, 0.12, '#ff9f1c', -0.5, 0.83, 0, 14),
    cyl(0.25, 0.18, 0.12, '#06d6a0', 0.1, 0.83, 0, 14),
    box(0.45, 0.06, 0.45, '#f4a261', 0.6, 0.83, 0, 0.02),
    sphere(0.14, '#ffd166', -0.5, 0.98, 0),
    sphere(0.14, '#e63946', 0.1, 0.98, 0),
  );
  snacks.rotation.y = Math.PI / 2;
  objects.push(obj('snacks', tr("Snack Table"), ['snacks'], snacks, -7.4, -3.4, 0.8, 2.0, [-6.4, -3.4]));

  const kitchen = group(
    box(2.6, 0.95, 0.9, '#f4f1ea'),
    box(2.7, 0.08, 1.0, '#3a3a4a', 0, 0.95, 0),
    box(0.6, 0.06, 0.4, '#b0bec5', -0.5, 0.98, 0),
    cyl(0.03, 0.03, 0.35, '#c0c0c0', -0.5, 1.0, -0.3, 6),
    box(0.9, 2.1, 0.9, '#cfd8dc', 1.8, 0, 0),
    box(0.06, 0.5, 0.06, '#888', 2.15, 1.1, 0.46),
    cyl(0.07, 0.05, 0.16, '#e63946', 0.4, 1.0, 0.1, 10),
  );
  objects.push(obj('kitchen', tr("Kitchen Sink"), ['water'], kitchen, 5.4, -7.4, 3.6, 1.0, [5.0, -6.3]));

  const bath = group(box(1.2, 2.3, 0.12, '#e0e1dd'), box(0.5, 0.3, 0.05, '#2ef2ff', 0, 1.8, 0.07), sphere(0.06, '#c0c0c0', 0.45, 1.05, 0.1));
  bath.rotation.y = Math.PI / 2;
  objects.push(obj('bathroom', tr("Bathroom"), ['restroom'], bath, -7.9, 5.4, 0.2, 1.2, [-7.0, 5.4]));

  const front = group(
    box(1.3, 2.4, 0.12, '#8d5524'),
    box(0.7, 0.9, 0.05, '#ffd8a8', 0, 1.3, 0.07),
    sphere(0.06, '#e9c46a', 0.5, 1.05, 0.1),
    box(0.3, 0.45, 0.1, '#222', 1.0, 1.2, 0.05),
    box(0.22, 0.3, 0.02, '#59c3ff', 1.0, 1.3, 0.11, 0.01),
  );
  objects.push(obj('frontDoor', tr("Front Door (Call a Ride)"), ['callRide'], front, -0.6, -7.9, 1.6, 0.2, [-0.6, -7.0]));

  const lamps = NEON.map((c) => new THREE.Color(c));
  const tmp = new THREE.Color();
  const update = (t: number) => {
    tiles.forEach((m, k) => {
      const phase = Math.floor(t * 2 + k * 0.37) % 4;
      m.emissive.copy(lamps[phase]);
      m.emissiveIntensity = 0.45 + 0.35 * Math.max(0, Math.sin(t * 6 + k));
    });
    spots.forEach((l, k) => {
      const a = t * 1.3 + (k * Math.PI * 2) / spots.length;
      l.position.set(2.5 + Math.cos(a) * 1.6, 2.2, -1 + Math.sin(a) * 1.6);
      l.intensity = 4 + 3 * Math.sin(t * 4 + k * 2);
      tmp.copy(lamps[k]).lerp(lamps[(k + 1) % 4], 0.5 + 0.5 * Math.sin(t * 0.7 + k));
      l.color.copy(tmp);
    });
    ball.rotation.y = t * 0.8;
  };
  update(0);

  return {
    id: 'party',
    title: tr("House Party"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(1, 0, 6),
    npcSpots: [
      new THREE.Vector3(0, 0, 2),
      new THREE.Vector3(4.8, 0, 1.8),
      new THREE.Vector3(1.4, 0, -2.4),
      new THREE.Vector3(-1.6, 0, -4.6),
      new THREE.Vector3(6, 0, -4.8),
      new THREE.Vector3(-2, 0, 4.8),
      new THREE.Vector3(3.6, 0, 4.6),
    ],
    lighting: 'club',
    crowd: ['party', 'popular', 'troubled', 'sporty'],
    update,
  };
};
