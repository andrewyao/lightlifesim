import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

export const buildSchool: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#f1e9d2', '#e4d8b8', 2), backWalls(half, '#a9cfe0', 3.2, '#f7f3e8'));
  root.add(windowOn('north', half, -5.4), windowOn('north', half, 5.4), windowOn('west', half, -4.5));

  // hallway strip along the west wall, with its own linoleum color
  root.add(rug(3, 10, '#c9d4c2', -6.5, 3));
  root.add(rug(0.25, 10, '#b5c2ad', -4.875, 3));

  const chalk = group(
    box(4.4, 1.7, 0.1, '#6e4a2f', 0, 0, 0),
    box(4.1, 1.45, 0.06, '#2f5d4a', 0, 0.12, 0.05),
    box(1.2, 0.04, 0.04, '#f6f6f0', -0.9, 1.0, 0.1, 0.01),
    box(1.6, 0.04, 0.04, '#f6f6f0', 0.4, 0.75, 0.1, 0.01),
    box(0.9, 0.04, 0.04, '#f6f6f0', -0.4, 0.5, 0.1, 0.01),
    box(4.2, 0.06, 0.16, '#8a6342', 0, -0.03, 0.1),
  );
  chalk.position.set(0, 0.95, -half + 0.08);
  root.add(chalk);

  const clock = group(cyl(0.32, 0.32, 0.06, '#ffffff'), cyl(0.36, 0.36, 0.04, '#e15b4f', 0, -0.01, 0));
  clock.rotation.x = Math.PI / 2;
  clock.position.set(2.75, 2.55, -half + 0.06);
  root.add(clock);
  const hand = box(0.04, 0.24, 0.02, '#222', 0, 0, 0, 0.01);
  hand.position.set(2.75, 2.55, -half + 0.12);
  root.add(hand);

  const posters: [number, string][] = [[-3.6, '#f2a541'], [3.6, '#e85d75']];
  for (const [x, c] of posters) root.add(box(0.9, 1.1, 0.04, c, x, 1.4, -half + 0.03), box(0.6, 0.12, 0.05, '#ffffff', x, 2.2, -half + 0.04));
  // bulletin board + pennant in the hallway
  root.add(box(0.05, 1.1, 1.8, '#c8935f', -half + 0.03, 1.2, 0.2));
  for (const [z, c] of [[-0.35, '#fff27a'], [0.2, '#8fd3ff'], [0.65, '#ff9fb2']] as const) root.add(box(0.06, 0.4, 0.35, c, -half + 0.05, 1.5, z, 0.01));
  root.add(box(0.05, 0.5, 1.4, '#2f6fb0', -half + 0.04, 2.4, 6.4));
  root.add(plant(7.2, -7.2), plant(-7.2, -7.2, 0.9), plant(7.2, 7.0, 0.8));

  const objects: SceneObject[] = [];

  const teacher = group(
    box(2.2, 0.08, 1.0, '#8c5a3c', 0, 0.78, 0),
    box(2.1, 0.7, 0.9, '#a46d48', 0, 0.08, 0),
    box(0.5, 0.06, 0.35, '#f5f5f5', -0.5, 0.86, 0.1),
    sphere(0.12, '#e63946', 0.6, 0.98, 0.1),
    box(0.03, 0.05, 0.03, '#3a6b35', 0.6, 1.08, 0.1, 0.01),
    box(0.3, 0.3, 0.22, '#3d5a80', 0.15, 0.86, -0.2),
    box(0.55, 0.5, 0.55, '#3d405b', 0, 0, -0.95),
    box(0.55, 0.6, 0.08, '#3d405b', 0, 0.5, -1.2),
  );
  objects.push(obj('teacherDesk', tr("Teacher's Desk"), ['askQuestion'], teacher, 0, -5.4, 2.2, 1.0, [0, -4.2]));

  const deskColors = ['#e9a23b', '#5aa9e6', '#7bc96f', '#ef6f6c', '#b48ee0', '#f2c14e'];
  let n = 0;
  for (const z of [-2.4, 0.6])
    for (const x of [-3, 0, 3]) {
      const c = deskColors[n];
      const desk = new THREE.Group();
      desk.add(group(
        box(1.2, 0.07, 0.7, '#d9b38c', 0, 0.72, 0),
        box(0.06, 0.72, 0.06, '#666', -0.52, 0, -0.28),
        box(0.06, 0.72, 0.06, '#666', 0.52, 0, -0.28),
        box(0.06, 0.72, 0.06, '#666', -0.52, 0, 0.28),
        box(0.06, 0.72, 0.06, '#666', 0.52, 0, 0.28),
        box(0.3, 0.04, 0.22, '#ffffff', -0.2, 0.79, 0.05, 0.01),
        box(0.5, 0.06, 0.45, c, 0, 0.45, 0.8),
        box(0.5, 0.5, 0.06, c, 0, 0.5, 1.02),
        cyl(0.03, 0.03, 0.45, '#666', 0, 0, 0.8, 8),
      ));
      desk.children[0].position.z = -0.35;
      n++;
      objects.push(obj(`desk${n}`, tr("Student Desk"), ['attendClass', 'askQuestion', 'goofOff', 'takeTest'], desk, x, z + 0.35, 1.2, 1.4, [x, z + 1.65]));
    }

  const lockerColors = ['#3f7fbf', '#e05a47', '#3f7fbf', '#f2b134', '#3f7fbf', '#4caf7a'];
  const lockers = group(box(4.2, 0.12, 0.6, '#555', 0, 0, 0));
  lockerColors.forEach((c, i) => {
    const lx = -1.75 + i * 0.7;
    lockers.add(box(0.66, 2.1, 0.55, c, lx, 0.12, 0, 0.03));
    lockers.add(box(0.4, 0.04, 0.02, '#1d2a3a', lx, 1.85, 0.28, 0.01));
    lockers.add(box(0.4, 0.04, 0.02, '#1d2a3a', lx, 1.75, 0.28, 0.01));
    lockers.add(box(0.05, 0.2, 0.04, '#cfd8dc', lx + 0.22, 1.0, 0.29, 0.01));
  });
  lockers.rotation.y = Math.PI / 2;
  objects.push(obj('lockers', tr("Lockers"), ['locker'], lockers, -7.6, 3.4, 0.6, 4.2, [-6.6, 3.4]));

  // hallway trophy case against the west wall
  const trophy = group(box(1.4, 1.6, 0.4, '#7a5236'), box(1.25, 1.1, 0.02, '#cfefff', 0, 0.35, 0.2, 0.01));
  for (const [tx, c] of [[-0.4, '#f4c542'], [0, '#c0c0c0'], [0.4, '#cd7f32']] as const) trophy.add(cyl(0.06, 0.1, 0.3, c, tx, 0.75, 0, 10));
  trophy.rotation.y = Math.PI / 2;
  trophy.position.set(-7.6, 0, -2.3);
  root.add(trophy);

  return {
    id: 'school',
    title: tr("School"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(2, 0, 6),
    npcSpots: [
      new THREE.Vector3(-5, 0, 6.5),
      new THREE.Vector3(5.2, 0, 4),
      new THREE.Vector3(-4.6, 0, -4.6),
      new THREE.Vector3(5, 0, -2),
      new THREE.Vector3(1.5, 0, 3.5),
      new THREE.Vector3(-1.5, 0, -4),
    ],
    lighting: 'indoor',
    crowd: ['studious', 'popular', 'kind', 'sporty', 'troubled', 'mentor'],
  };
};
