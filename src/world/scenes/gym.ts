import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

function treadmill(accent: string) {
  return group(
    box(0.9, 0.22, 2.0, '#2b2d42'),
    box(0.7, 0.04, 1.8, '#4a4e69', 0, 0.22, 0.05),
    box(0.08, 1.2, 0.08, '#8d99ae', -0.4, 0, -0.9),
    box(0.08, 1.2, 0.08, '#8d99ae', 0.4, 0, -0.9),
    box(0.9, 0.08, 0.08, '#8d99ae', 0, 1.0, -0.75),
    box(0.9, 0.32, 0.25, accent, 0, 1.2, -0.9),
  );
}

function mat3(color: string, x: number, z: number) {
  const m = rug(0.8, 1.9, color, x, z);
  m.position.y += 0.01;
  return m;
}

export const buildGym: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#4b5563', '#424a57', 2), backWalls(half, '#3fb6a8', 3.4, '#f4f1de'));
  root.add(windowOn('north', half, -4.8, 2.6, 1.2), windowOn('west', half, -4.6, 2.4, 1.2));

  // half court in the east, wood boards and painted key
  const court = [rug(5, 8, '#d9a066', 5.5, -4), rug(2.4, 3, '#e07a5f', 5.5, -5.9), rug(2.4, 0.06, '#ffffff', 5.5, -4.4)];
  for (const r of court.slice(1)) r.position.y += 0.01;
  root.add(...court);
  // stretching zone for yoga
  root.add(rug(5, 3, '#a7c4a0', -4, 4.6), mat3('#9b5de5', -5.5, 4.6), mat3('#00bbf9', -2.6, 4.6));

  // banner, mirror and motivational posters
  root.add(box(3.2, 0.6, 0.05, '#f15bb5', 0.4, 2.4, -half + 0.03), box(2.6, 0.12, 0.06, '#ffffff', 0.4, 2.6, -half + 0.05, 0.02));
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.6, 3.2), new THREE.MeshStandardMaterial({ color: '#dfefff', metalness: 0.9, roughness: 0.05 }));
  mirror.position.set(-half + 0.04, 1.4, 4.6);
  root.add(mirror);
  root.add(box(0.05, 0.9, 0.7, '#fee440', -half + 0.03, 1.4, 0.2), box(0.05, 0.9, 0.7, '#f15bb5', -half + 0.03, 1.4, -0.7));
  root.add(plant(-7.2, -7.2), plant(7.3, 7.2, 0.8));

  // kettlebells lined against the north wall
  for (const [x, c] of [[-2.6, '#ef476f'], [-2.1, '#ffd166'], [-1.6, '#06d6a0']] as const)
    root.add(sphere(0.18, c, x, 0.18, -7.6), box(0.2, 0.12, 0.05, '#222', x, 0.32, -7.6, 0.02));

  const objects: SceneObject[] = [];

  const bench = group(
    box(0.4, 0.45, 1.5, '#2b2d42', 0, 0, 0.2),
    box(0.45, 0.1, 1.5, '#e63946', 0, 0.45, 0.2),
    box(0.08, 1.2, 0.08, '#8d99ae', -0.55, 0, -0.5),
    box(0.08, 1.2, 0.08, '#8d99ae', 0.55, 0, -0.5),
    cyl(0.03, 0.03, 1.6, '#c0c0c0', 0, 0.35, -0.5, 8),
    cyl(0.25, 0.25, 0.08, '#222', -0.7, 1.11, -0.5, 16),
    cyl(0.25, 0.25, 0.08, '#222', 0.7, 1.11, -0.5, 16),
  );
  for (const i of [4, 5, 6]) bench.children[i].rotation.z = Math.PI / 2;
  objects.push(obj('benchPress', tr("Bench Press"), ['workout'], bench, -5, -5.6, 1.6, 2.0, [-3.7, -5.4]));

  const rack = group(box(2.6, 0.15, 0.6, '#2b2d42'), box(2.6, 0.08, 0.5, '#555', 0, 0.55, 0), box(2.6, 0.08, 0.5, '#555', 0, 0.95, 0));
  for (const lx of [-1.25, 1.25]) rack.add(box(0.08, 1.0, 0.55, '#2b2d42', lx, 0, 0));
  const dbColors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#073b4c'];
  dbColors.forEach((c, i) => {
    const lx = -1.0 + i * 0.5;
    for (const y of [0.63, 1.03]) {
      rack.add(box(0.12, 0.16, 0.16, c, lx - 0.13, y, 0, 0.04));
      rack.add(box(0.12, 0.16, 0.16, c, lx + 0.13, y, 0, 0.04));
      rack.add(box(0.16, 0.04, 0.04, '#bbb', lx, y + 0.06, 0, 0.01));
    }
  });
  rack.rotation.y = Math.PI / 2;
  objects.push(obj('dumbbells', tr("Dumbbell Rack"), ['workout'], rack, -7.55, -1.4, 0.7, 2.6, [-6.5, -1.4]));

  objects.push(obj('treadmillA', tr("Treadmill"), ['treadmill'], treadmill('#e63946'), -1.4, -6.4, 0.9, 2.0, [-1.4, -4.8]));
  objects.push(obj('treadmillB', tr("Treadmill"), ['treadmill'], treadmill('#118ab2'), 0.8, -6.4, 0.9, 2.0, [0.8, -4.8]));

  const hoop = group(
    box(0.6, 0.12, 0.6, '#2b2d42'),
    cyl(0.07, 0.09, 3.0, '#8d99ae', 0, 0, -0.1, 10),
    box(1.6, 1.0, 0.08, '#ffffff', 0, 2.7, 0.0),
    box(0.6, 0.45, 0.09, '#e63946', 0, 2.8, 0.0, 0.01),
    box(0.5, 0.35, 0.1, '#ffffff', 0, 2.85, 0.0, 0.01),
  );
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 6, 16), new THREE.MeshStandardMaterial({ color: '#ff6b35' }));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 2.85, 0.32);
  hoop.add(rim);
  hoop.add(sphere(0.14, '#e76f2e', 0.5, 0.14, 0.6));
  objects.push(obj('hoop', tr("Basketball Hoop"), ['basketball'], hoop, 5.5, -7.4, 1.6, 0.8, [5.5, -3.8]));

  const mats = group(box(0.7, 0.12, 0.25, '#7b2cbf', 0, 0, 0), cyl(0.09, 0.09, 0.7, '#ff99c8', 0, 0.21, 0, 10));
  mats.children[1].rotation.z = Math.PI / 2;
  mats.add(mat3('#ff99c8', 0, 1.2));
  objects.push(obj('yoga', tr("Yoga Mat"), ['yoga'], mats, -4, 3.4, 0.8, 0.3, [-4, 4.6]));

  const fountain = group(
    box(0.5, 0.9, 0.45, '#cfd8dc'),
    box(0.55, 0.12, 0.5, '#b0bec5', 0, 0.9, 0),
    cyl(0.02, 0.02, 0.1, '#888', 0.1, 1.02, 0.1, 6),
  );
  const water = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: '#8fd3ff', emissive: '#5ab4ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.8 }));
  water.position.set(0.05, 1.12, 0.12);
  fountain.add(water);
  fountain.rotation.y = Math.PI / 2;
  objects.push(obj('fountain', tr("Water Fountain"), ['water'], fountain, -7.7, 1.6, 0.5, 0.6, [-6.9, 1.6]));

  return {
    id: 'gym',
    title: tr("Gym"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(1, 0, 6),
    npcSpots: [
      new THREE.Vector3(-3, 0, 1.2),
      new THREE.Vector3(3, 0, 2),
      new THREE.Vector3(5.2, 0, 4),
      new THREE.Vector3(-3.4, 0, -3),
      new THREE.Vector3(4.2, 0, -1.2),
      new THREE.Vector3(0, 0, 3),
    ],
    lighting: 'indoor',
    crowd: ['sporty', 'popular', 'mentor'],
    update(t) {
      water.scale.setScalar(1 + Math.sin(t * 6) * 0.25);
    },
  };
};
