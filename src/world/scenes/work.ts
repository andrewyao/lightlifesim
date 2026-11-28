import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, mat, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

function cafeTable(top: string, seat: string) {
  return group(
    cyl(0.55, 0.55, 0.06, top, 0, 0.72, 0, 20),
    cyl(0.06, 0.08, 0.72, '#3d2b1f', 0, 0, 0, 8),
    box(0.45, 0.45, 0.45, seat, -0.75, 0, 0),
    box(0.08, 0.5, 0.45, seat, -0.95, 0.45, 0),
    box(0.45, 0.45, 0.45, seat, 0.75, 0, 0),
    box(0.08, 0.5, 0.45, seat, 0.95, 0.45, 0),
    cyl(0.07, 0.06, 0.12, '#ffffff', 0.15, 0.78, 0.1, 10),
    cyl(0.12, 0.12, 0.02, '#ffffff', -0.15, 0.78, -0.1, 12),
  );
}

function pendant(x: number, z: number) {
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 14, 1, true), mat('#2f3e46', { rough: 0.6 }));
  shade.position.set(x, 2.6, z);
  const bulb = sphere(0.1, '#fff1c1', x, 2.48, z);
  bulb.material = mat('#fff1c1', { emissive: '#ffd27a', ei: 1.2 });
  return group(cyl(0.01, 0.01, 0.8, '#222', x, 2.75, z, 4), shade, bulb);
}

export const buildWork: SceneBuilder = () => {
  const half = 7;
  const root = new THREE.Group();
  root.add(floor(half, '#c69c72', '#b5895f', 1.75), backWalls(half, '#a8d5ba', 3.2, '#5c3d2e'));
  root.add(windowOn('west', half, 3.2, 2.6, 1.4, '#5c3d2e'));
  root.add(rug(3.5, 2.4, '#e07a5f', 3, 1.2), rug(3, 2.2, '#f2cc8f', -2.6, 3.4));

  // chalk menu board and a string of warm pendants above the counter
  const menu = group(box(3.2, 1.2, 0.08, '#3d2b1f'), box(2.95, 1.0, 0.05, '#283618', 0, 0.1, 0.05));
  for (let i = 0; i < 4; i++) menu.add(box(1.0 + (i % 2) * 0.5, 0.06, 0.04, '#fefae0', -0.5 + (i % 2) * 0.25, 0.28 + i * 0.2, 0.08, 0.01));
  menu.position.set(-1, 1.85, -half + 0.06);
  root.add(menu, pendant(-2.4, -5), pendant(-1, -5), pendant(0.4, -5));
  root.add(box(0.9, 1.1, 0.04, '#e9c46a', 5.4, 1.4, -half + 0.03), sphere(0.25, '#6f4518', 5.4, 2.0, -half + 0.08));
  root.add(plant(-6.3, -6.3, 0.9), plant(6.3, -6.3), plant(6.3, 6.3, 0.8), plant(-6.3, 6.3, 0.8));

  const objects: SceneObject[] = [];

  const counter = group(
    box(4.0, 1.0, 0.9, '#7f5539'),
    box(4.1, 0.08, 1.0, '#ddb892', 0, 1.0, 0),
    box(3.6, 0.5, 0.05, '#9c6644', 0, 0.3, 0.46),
    box(0.55, 0.35, 0.45, '#333', -1.2, 1.08, 0),
    box(0.45, 0.2, 0.06, '#59c3ff', -1.2, 1.25, 0.2, 0.01),
    box(1.2, 0.5, 0.7, '#fefae0', 0.9, 1.08, 0),
  );
  const pastries = ['#d4a373', '#e76f51', '#f4a261', '#bc6c25'];
  pastries.forEach((c, i) => counter.add(sphere(0.1, c, 0.5 + i * 0.26, 1.28, 0.05)));
  (counter.children[5] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.45, roughness: 0.1 });
  objects.push(obj('register', tr("Register"), ['shift', 'helpCustomer'], counter, -1, -4.2, 4.0, 1.0, [-1, -5.6]));

  const espresso = group(
    box(1.8, 0.95, 0.6, '#5c3d2e'),
    box(1.9, 0.06, 0.65, '#ddb892', 0, 0.95, 0),
    box(0.9, 0.6, 0.45, '#c0c4c8', -0.3, 1.0, -0.05),
    box(0.9, 0.1, 0.48, '#8d99ae', -0.3, 1.6, -0.05),
    cyl(0.05, 0.05, 0.12, '#222', -0.5, 1.15, 0.24, 8),
    cyl(0.05, 0.05, 0.12, '#222', -0.1, 1.15, 0.24, 8),
    cyl(0.07, 0.06, 0.14, '#ffffff', -0.5, 1.01, 0.26, 10),
    cyl(0.16, 0.16, 0.35, '#bc6c25', 0.55, 1.0, 0, 12),
  );
  objects.push(obj('espresso', tr("Espresso Machine"), ['shift'], espresso, 2.4, -6.65, 1.8, 0.7, [2.4, -5.7]));

  const door = group(
    box(1.2, 2.3, 0.12, '#6b4f3a'),
    box(0.9, 0.5, 0.05, '#fefae0', 0, 1.6, 0.07),
    sphere(0.06, '#e9c46a', 0.45, 1.05, 0.1),
  );
  door.rotation.y = Math.PI / 2;
  objects.push(obj('office', tr("Manager's Office"), ['askRaise'], door, -6.9, -1.4, 0.2, 1.2, [-6.0, -1.4]));

  objects.push(obj('table1', tr("Café Table"), ['eat'], cafeTable('#ffffff', '#e07a5f'), 3, 1.2, 2.2, 1.0, [3, 2.3]));
  objects.push(obj('table2', tr("Café Table"), ['eat'], cafeTable('#fefae0', '#3d5a80'), -2.6, 3.4, 2.2, 1.0, [-2.6, 4.5]));
  objects.push(obj('table3', tr("Window Table"), ['eat'], cafeTable('#ffffff', '#81b29a'), 4.4, -2.2, 2.2, 1.0, [4.4, -1.1]));

  return {
    id: 'work',
    title: tr("Café Job"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(0.4, 0, 5.4),
    npcSpots: [
      new THREE.Vector3(0.6, 0, -2.8),
      new THREE.Vector3(-4.6, 0, 1.4),
      new THREE.Vector3(6, 0, 0),
      new THREE.Vector3(0.4, 0, 0.6),
      new THREE.Vector3(-4.6, 0, 5.4),
      new THREE.Vector3(4.6, 0, 5.2),
    ],
    lighting: 'indoor',
    crowd: ['kind', 'popular'],
  };
};
