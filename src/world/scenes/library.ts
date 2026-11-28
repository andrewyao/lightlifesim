import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, lamp, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

const SPINES = ['#c0392b', '#2e86ab', '#e9c46a', '#3c6e47', '#f4a261', '#7d5ba6', '#264653', '#e76f51'];

function shelf(w: number, seed: number) {
  const g = group(box(w, 2.4, 0.55, '#6d4a31'), box(w - 0.1, 0.06, 0.5, '#5a3c27', 0, 2.36, 0));
  const cols = Math.floor((w - 0.3) / 0.2);
  for (let r = 0; r < 4; r++) {
    g.add(box(w - 0.12, 0.05, 0.5, '#8a6142', 0, 0.12 + r * 0.56, 0.02, 0.01));
    for (let i = 0; i < cols; i += 2) {
      const h = 0.36 + ((i * 7 + r * 3 + seed) % 4) * 0.035;
      g.add(box(0.36, h, 0.36, SPINES[(i + r * 3 + seed) % SPINES.length], -w / 2 + 0.3 + i * 0.2, 0.17 + r * 0.56, 0.06, 0.015));
    }
  }
  return g;
}

function chair(color: string, x: number, z: number, back: 1 | -1) {
  return group(
    box(0.45, 0.06, 0.45, color, x, 0.45, z),
    box(0.45, 0.5, 0.06, color, x, 0.5, z + back * 0.2),
    cyl(0.03, 0.03, 0.45, '#5a3c27', x, 0, z, 8),
  );
}

export const buildLibrary: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#b98b5e', '#a77a50', 2), backWalls(half, '#e8dcc0', 3.4, '#7a5236'));
  root.add(windowOn('west', half, 1.5, 2.2, 1.5, '#7a5236'), windowOn('west', half, 5.2, 2.2, 1.5, '#7a5236'));
  root.add(rug(6, 4, '#7a3b3b', 0.5, -2.5), rug(3.2, 3, '#3f6e5a', -5.2, 5));
  root.add(plant(7.2, -7.2), plant(-7.2, -7.2, 0.9), plant(7.2, 7.2, 0.8), lamp(-6.9, 3.2, '#ffd59a', 1.7));

  // "QUIET PLEASE" sign and a framed map on the walls
  root.add(box(1.8, 0.4, 0.05, '#2f4858', 5.3, 2.6, -half + 0.03), box(1.4, 0.08, 0.06, '#f4e9cd', 5.3, 2.76, -half + 0.05, 0.01));
  root.add(box(0.05, 1.0, 1.4, '#7a5236', -half + 0.03, 1.4, -4.5), box(0.06, 0.85, 1.25, '#cfe3c1', -half + 0.05, 1.47, -4.5, 0.01));

  const objects: SceneObject[] = [];

  const fiction = shelf(3, 0);
  objects.push(obj('shelfFiction', tr("Fiction Shelf"), ['read'], fiction, -4.6, -7.6, 3, 0.6, [-4.6, -6.6]));
  const science = shelf(3, 3);
  objects.push(obj('shelfScience', tr("Science Shelf"), ['read'], science, -1.1, -7.6, 3, 0.6, [-1.1, -6.6]));
  const money = shelf(3, 5);
  money.add(box(1.2, 0.3, 0.05, '#2a9d8f', 0, 2.5, 0.25), box(0.9, 0.08, 0.06, '#f4e9cd', 0, 2.6, 0.28, 0.01));
  objects.push(obj('shelfMoney', tr("Money & Careers"), ['researchMoney', 'read'], money, 2.4, -7.6, 3, 0.6, [2.4, -6.6]));
  const history = shelf(2.6, 6);
  history.rotation.y = Math.PI / 2;
  objects.push(obj('shelfHistory', tr("History Shelf"), ['read'], history, -7.6, -1.6, 0.6, 2.6, [-6.6, -1.6]));

  const study = group(
    box(2.4, 0.08, 1.2, '#c49a6c', 0, 0.74, 0),
    box(0.1, 0.74, 1.0, '#8a6142', -1.05, 0, 0),
    box(0.1, 0.74, 1.0, '#8a6142', 1.05, 0, 0),
    box(0.35, 0.05, 0.25, '#f5f1e6', -0.5, 0.82, 0.1, 0.01),
    box(0.3, 0.12, 0.22, '#c0392b', 0.4, 0.82, -0.2, 0.01),
    chair('#3f6e5a', -0.55, 0.8, 1),
    chair('#3f6e5a', 0.55, 0.8, 1),
  );
  const studyLamp = group(cyl(0.12, 0.14, 0.04, '#2b5a3f'), cyl(0.02, 0.02, 0.35, '#c9a227'), box(0.36, 0.1, 0.16, '#2b8a5a', 0, 0.35, 0));
  studyLamp.position.set(0, 0.78, -0.3);
  study.add(studyLamp);
  objects.push(obj('studyTable', tr("Quiet Study Table"), ['study'], study, -2.2, -2.4, 2.4, 2.0, [-2.2, -0.8]));

  const groupTable = group(
    box(2.6, 0.08, 1.5, '#b0855a', 0, 0.74, 0),
    cyl(0.14, 0.2, 0.74, '#7a5236', -0.8, 0, 0, 12),
    cyl(0.14, 0.2, 0.74, '#7a5236', 0.8, 0, 0, 12),
    box(0.5, 0.05, 0.35, '#ffffff', -0.6, 0.82, 0.2, 0.01),
    box(0.5, 0.05, 0.35, '#fff3b0', 0.5, 0.82, -0.25, 0.01),
    box(0.35, 0.25, 0.25, '#2e86ab', 0.1, 0.82, 0.1, 0.02),
    chair('#7d5ba6', -0.7, 0.95, 1),
    chair('#7d5ba6', 0.7, 0.95, 1),
  );
  objects.push(obj('groupTable', tr("Group Study Table"), ['studyGroup', 'study'], groupTable, 3.2, -2.4, 2.6, 2.4, [3.2, -0.6]));

  const pc = group(
    box(1.6, 0.07, 0.8, '#ddd3c0', 0, 0.74, 0),
    box(0.08, 0.74, 0.7, '#999', -0.72, 0, 0),
    box(0.08, 0.74, 0.7, '#999', 0.72, 0, 0),
    box(0.8, 0.55, 0.06, '#222', 0, 0.9, -0.2),
    box(0.1, 0.12, 0.1, '#333', 0, 0.78, -0.2),
    box(0.5, 0.03, 0.18, '#444', 0, 0.8, 0.12, 0.01),
  );
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.44), new THREE.MeshStandardMaterial({ color: '#9be7ff', emissive: '#59c3ff', emissiveIntensity: 0.7 }));
  screen.position.set(0, 1.175, -0.165);
  pc.add(screen);
  objects.push(obj('computer', tr("Public Computer"), ['onlineCourse', 'researchMoney'], pc, 5.6, 1.6, 1.6, 0.8, [5.6, 2.6]));

  const armchair = group(
    box(1.1, 0.45, 1.0, '#c56b4a'),
    box(1.1, 0.65, 0.25, '#a8573a', 0, 0.35, -0.38),
    box(0.22, 0.6, 1.0, '#a8573a', -0.45, 0, 0),
    box(0.22, 0.6, 1.0, '#a8573a', 0.45, 0, 0),
    box(0.5, 0.12, 0.45, '#f4e1c1', 0, 0.45, 0.05),
  );
  objects.push(obj('readingNook', tr("Reading Nook"), ['read'], armchair, -5.4, 4.6, 1.1, 1.0, [-5.4, 5.7]));

  const globe = group(cyl(0.18, 0.24, 0.06, '#7a5236'), cyl(0.03, 0.03, 0.9, '#7a5236'), sphere(0.3, '#4f9dcc', 0, 1.15, 0), sphere(0.15, '#6dbb6a', 0.16, 1.22, 0.14));
  globe.position.set(-3.6, 0, 6.9);
  root.add(globe);

  return {
    id: 'library',
    title: tr("Library"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(1, 0, 6),
    npcSpots: [
      new THREE.Vector3(0.4, 0, 2),
      new THREE.Vector3(-4, 0, 0.6),
      new THREE.Vector3(4, 0, 4.5),
      new THREE.Vector3(5.6, 0, -5),
      new THREE.Vector3(-3.4, 0, -5.2),
      new THREE.Vector3(1.2, 0, -5.2),
    ],
    lighting: 'indoor',
    crowd: ['studious', 'kind'],
  };
};
