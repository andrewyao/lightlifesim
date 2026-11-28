import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, obj, plant, rug, sphere } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

function booth(seat: string) {
  return group(
    box(0.55, 0.45, 1.8, seat, -0.95, 0, 0),
    box(0.2, 1.1, 1.8, seat, -1.15, 0, 0),
    box(0.55, 0.45, 1.8, seat, 0.95, 0, 0),
    box(0.2, 1.1, 1.8, seat, 1.15, 0, 0),
    box(1.2, 0.07, 0.9, '#5c3a21', 0, 0.74, -0.2),
    cyl(0.07, 0.1, 0.74, '#3b2414', 0, 0, -0.2, 8),
    cyl(0.07, 0.05, 0.2, '#f2c14e', 0.2, 0.81, -0.1, 10),
    cyl(0.12, 0.12, 0.04, '#ffffff', -0.25, 0.81, -0.3, 12),
  );
}

/** Neon tube whose material is unique so it can flicker on its own. */
function neon(w: number, h: number, color: string) {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 });
  return { mesh: new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), m), m };
}

export const buildPub: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#5b3a29', '#4e3122', 2), backWalls(half, '#2f3d36', 3.4, '#a47148'));
  root.add(rug(3.4, 5.4, '#7f1d1d', -5.8, 0.8), rug(2.2, 0.08, '#e9c46a', 6.4, -4.6));
  root.add(plant(7.3, 7.3, 0.8), plant(-7.2, -7.2, 0.8));

  // back bar: shelves of glowing bottles behind the counter
  const backBar = group(box(6, 0.9, 0.5, '#3b2414'), box(6, 0.06, 0.45, '#a47148', 0, 1.6, 0), box(6, 0.06, 0.45, '#a47148', 0, 2.2, 0));
  const bottle = ['#2a9d8f', '#e9c46a', '#e76f51', '#8ab17d', '#c0c4c8'];
  for (let i = 0; i < 14; i++) {
    const x = -2.7 + i * 0.42;
    const y = i % 2 ? 1.66 : 2.26;
    backBar.add(cyl(0.07, 0.08, 0.32, bottle[i % bottle.length], x, y, 0, 8));
  }
  backBar.position.set(-1, 0, -7.6);
  root.add(backBar);

  const flicker: { m: THREE.MeshStandardMaterial; base: number; seed: number }[] = [];
  const addNeon = (w: number, h: number, c: string, x: number, y: number, z: number, seed: number) => {
    const n = neon(w, h, c);
    n.mesh.position.set(x, y, z);
    root.add(n.mesh);
    flicker.push({ m: n.m, base: 1.4, seed });
  };
  addNeon(2.4, 0.12, '#ff3c78', -1, 2.85, -half + 0.08, 1);
  addNeon(1.6, 0.12, '#2ef2ff', -1, 2.6, -half + 0.08, 2);
  addNeon(0.08, 1.2, '#b14bff', -half + 0.08, 1.8, 4.6, 3);
  addNeon(0.08, 0.12, '#b14bff', -half + 0.08, 2.4, 3.8, 4);

  const lamps = [-3, 1].map((x) => {
    const l = new THREE.PointLight('#ffb35c', 3.5, 6, 1.6);
    l.position.set(x, 2.4, -4.2);
    root.add(l, sphere(0.12, '#ffcf8a', x, 2.5, -4.2), cyl(0.01, 0.01, 0.8, '#222', x, 2.6, -4.2, 4));
    return l;
  });

  const objects: SceneObject[] = [];

  const bar = group(
    box(6.0, 1.05, 0.9, '#6b3e26'),
    box(6.2, 0.08, 1.0, '#a47148', 0, 1.05, 0),
    box(6.0, 0.08, 0.1, '#c9a227', 0, 0.2, 0.5),
    cyl(0.04, 0.04, 0.5, '#c9a227', -1.8, 1.13, -0.2, 6),
    cyl(0.04, 0.04, 0.5, '#c9a227', -1.6, 1.13, -0.2, 6),
    cyl(0.07, 0.05, 0.2, '#f2c14e', 0.4, 1.13, 0.2, 10),
    cyl(0.07, 0.05, 0.2, '#e9f5db', 1.6, 1.13, 0.15, 10),
  );
  for (let i = 0; i < 5; i++) {
    const sx = -2.4 + i * 1.2;
    bar.add(cyl(0.05, 0.08, 0.72, '#222', sx, 0, 0.9, 8), cyl(0.22, 0.22, 0.08, '#b23a48', sx, 0.72, 0.9, 14));
  }
  objects.push(obj('bar', tr("Bar"), ['drink', 'soda', 'water', 'leaveDrink'], bar, -1, -5.0, 6.0, 1.0, [-0.6, -3.6]));

  const b1 = booth('#9b2226');
  b1.rotation.y = Math.PI / 2;
  objects.push(obj('booth1', tr("Booth"), ['mingle', 'eat'], b1, -7.0, -1.2, 1.8, 2.6, [-5.5, -1.2]));
  const b2 = booth('#005f73');
  b2.rotation.y = Math.PI / 2;
  objects.push(obj('booth2', tr("Booth"), ['mingle', 'eat'], b2, -7.0, 2.4, 1.8, 2.6, [-5.5, 2.4]));

  const dart = group(cyl(0.38, 0.38, 0.06, '#1b1b1b', 0, 0, 0, 24), cyl(0.28, 0.28, 0.07, '#e63946', 0, 0, 0, 20), cyl(0.16, 0.16, 0.08, '#2a9d8f', 0, 0, 0, 16), cyl(0.05, 0.05, 0.09, '#f2c14e', 0, 0, 0, 10));
  dart.rotation.x = Math.PI / 2;
  dart.position.y = 1.7;
  const dartObj = group(dart, box(1.2, 1.4, 0.06, '#3b2414', 0, 1.0, -0.05));
  objects.push(obj('darts', tr("Dartboard"), ['gameDarts'], dartObj, 6.4, -7.8, 1.2, 0.3, [6.4, -4.8]));

  const restroom = group(box(1.2, 2.3, 0.12, '#a47148'), box(0.4, 0.4, 0.05, '#e9f5db', 0, 1.7, 0.07), sphere(0.06, '#c9a227', 0.45, 1.05, 0.1));
  objects.push(obj('restroom', tr("Restroom"), ['restroom'], restroom, 3.8, -7.9, 1.2, 0.2, [3.8, -7.0]));

  const phone = group(
    box(0.5, 0.8, 0.3, '#1d3557', 0, 1.0, 0),
    box(0.3, 0.3, 0.05, '#a8dadc', 0, 1.35, 0.16, 0.01),
    box(0.08, 0.35, 0.1, '#111', -0.18, 1.1, 0.18, 0.02),
    box(0.6, 0.25, 0.05, '#f2c14e', 0, 1.95, 0.05),
  );
  phone.rotation.y = Math.PI / 2;
  objects.push(obj('payphone', tr("Payphone (Call a Taxi)"), ['callRide'], phone, -7.8, 6.2, 0.4, 0.6, [-7.0, 6.2]));

  const stage = group(
    box(3.0, 0.25, 2.0, '#2b2d42'),
    box(3.0, 0.04, 0.08, '#c9a227', 0, 0.25, 0.96, 0.01),
    cyl(0.02, 0.03, 1.4, '#888', 0.4, 0.25, 0.2, 6),
    sphere(0.07, '#333', 0.4, 1.7, 0.2),
    box(0.6, 0.8, 0.5, '#111', -1.1, 0.25, -0.6),
    box(0.6, 0.8, 0.5, '#111', 1.1, 0.25, -0.6),
    box(0.9, 0.18, 0.3, '#8d5524', -0.3, 0.25, -0.2),
  );
  const stageGlow = neon(2.6, 0.1, '#ffe03a');
  stageGlow.mesh.position.set(0, 2.4, -0.95);
  stage.add(stageGlow.mesh);
  flicker.push({ m: stageGlow.m, base: 1.2, seed: 5 });
  objects.push(obj('stage', tr("Open Mic Stage"), ['mingle'], stage, 5.2, 4.2, 3.0, 2.0, [5.2, 5.8]));
  const stageLight = new THREE.PointLight('#ff7ac6', 4, 6, 1.6);
  stageLight.position.set(5.2, 2.6, 4.4);
  root.add(stageLight);

  const update = (t: number) => {
    for (const f of flicker) {
      const blink = Math.sin(t * 23 + f.seed * 7) > 0.96 ? 0.25 : 1;
      f.m.emissiveIntensity = f.base * blink * (0.9 + 0.1 * Math.sin(t * 3 + f.seed));
    }
    lamps.forEach((l, i) => (l.intensity = 3.3 + 0.3 * Math.sin(t * 1.7 + i)));
    stageLight.intensity = 3.5 + Math.sin(t * 2) * 1;
  };
  update(0);

  return {
    id: 'pub',
    title: tr("Pub"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(0, 0, 6),
    npcSpots: [
      new THREE.Vector3(-2.6, 0, -3.2),
      new THREE.Vector3(1.6, 0, -3.2),
      new THREE.Vector3(-3.6, 0, 1),
      new THREE.Vector3(1, 0, 1.6),
      new THREE.Vector3(4.6, 0, -2.6),
      new THREE.Vector3(-3, 0, 4.6),
      new THREE.Vector3(2, 0, 4.6),
    ],
    lighting: 'night',
    crowd: ['party', 'troubled', 'popular'],
    update,
  };
};
