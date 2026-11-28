import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, mat, obj, plant, rug, sphere } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

function rack(colors: string[]) {
  const g = group(
    box(2.0, 0.08, 0.5, '#9aa0a6'),
    cyl(0.03, 0.03, 1.6, '#c0c4c8', -0.9, 0, 0, 8),
    cyl(0.03, 0.03, 1.6, '#c0c4c8', 0.9, 0, 0, 8),
    box(1.9, 0.04, 0.04, '#c0c4c8', 0, 1.56, 0, 0.01),
  );
  colors.forEach((c, i) => g.add(box(0.26, 0.75, 0.42, c, -0.75 + i * 0.3, 0.78, 0, 0.05)));
  return g;
}

/** Emissive sign plate mounted flat against the north wall. */
function sign(w: number, color: string, glow: string, x: number, y: number, z: number) {
  const plate = box(w, 0.5, 0.08, color, x, y, z);
  const text = new THREE.Mesh(new THREE.BoxGeometry(w * 0.75, 0.16, 0.04), mat(glow, { emissive: glow, ei: 0.9 }));
  text.position.set(x, y + 0.25, z + 0.06);
  return group(plate, text);
}

export const buildMall: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#f4eef8', '#e6dcef', 2), backWalls(half, '#c3aed6', 3.6, '#ffffff'));

  // storefront zones: boutique (west), salon (east), food court (front east)
  root.add(rug(5, 5, '#ffd6e0', -5.4, -4.6), rug(3.6, 3.6, '#d0f4de', 5.6, -5.6), rug(6, 5, '#fff1c1', 4.8, 4.2));
  root.add(sign(3.2, '#ff5d8f', '#ffe3ec', -4.6, 2.6, -half + 0.06), sign(2.4, '#3bb273', '#e6fff0', 5.4, 2.6, -half + 0.06));
  root.add(box(3.2, 0.12, 0.6, '#ff5d8f', -4.6, 2.4, -half + 0.32), box(2.4, 0.12, 0.6, '#3bb273', 5.4, 2.4, -half + 0.32));
  // a shop window with mannequins on the west wall
  root.add(box(0.05, 1.8, 3.4, '#bfe6ff', -half + 0.03, 0.4, 2.4));
  for (const [z, c] of [[1.5, '#5e60ce'], [3.2, '#ff9f1c']] as const)
    root.add(cyl(0.18, 0.22, 0.9, c, -7.6, 0.3, z, 12), sphere(0.17, '#f1e3d3', -7.6, 1.4, z), cyl(0.2, 0.2, 0.06, '#888', -7.6, 0, z, 12), cyl(0.03, 0.03, 0.3, '#888', -7.6, 0, z, 6));
  // posters between stores
  root.add(box(1.0, 1.4, 0.05, '#00bbf9', 0.4, 1.0, -half + 0.03), box(0.7, 0.2, 0.06, '#fee440', 0.4, 1.9, -half + 0.05));
  root.add(plant(-1.6, -7.3, 1.1), plant(2.4, -7.3, 1.1), plant(-7.2, 7.2), plant(7.3, -1.8, 0.9));

  const objects: SceneObject[] = [];

  objects.push(obj('rackTops', tr("Tops Rack"), ['browse', 'buyClothes'], rack(['#ff5d8f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#f15bb5']), -5.6, -5.4, 2.0, 0.6, [-5.6, -4.4]));
  objects.push(obj('rackJackets', tr("Jackets Rack"), ['browse', 'buyClothes'], rack(['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51', '#3d405b']), -5.6, -2.8, 2.0, 0.6, [-5.6, -1.8]));

  const salon = group(
    cyl(0.35, 0.4, 0.1, '#444', 0, 0, 0, 16),
    cyl(0.07, 0.07, 0.45, '#999', 0, 0.1, 0, 8),
    box(0.7, 0.15, 0.7, '#1b998b', 0, 0.55, 0),
    box(0.7, 0.75, 0.15, '#1b998b', 0, 0.7, -0.3),
    box(0.12, 0.25, 0.6, '#147a6e', -0.36, 0.7, 0),
    box(0.12, 0.25, 0.6, '#147a6e', 0.36, 0.7, 0),
  );
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), new THREE.MeshStandardMaterial({ color: '#e6f4ff', metalness: 0.9, roughness: 0.05 }));
  mirror.position.set(5.6, 1.6, -half + 0.05);
  root.add(mirror, box(1.3, 1.6, 0.04, '#f2c14e', 5.6, 0.8, -half + 0.02));
  objects.push(obj('salon', tr("Salon Chair"), ['haircut'], salon, 5.6, -5.6, 1.0, 1.0, [5.6, -4.3]));

  const fountain = group(
    cyl(1.3, 1.4, 0.5, '#dfe7fd', 0, 0, 0, 28),
    cyl(0.3, 0.4, 1.0, '#cdd7f5', 0, 0.3, 0, 14),
    cyl(0.6, 0.5, 0.15, '#dfe7fd', 0, 1.2, 0, 20),
  );
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.05, 28), new THREE.MeshStandardMaterial({ color: '#6fc3ff', emissive: '#3aa0ff', emissiveIntensity: 0.35, roughness: 0.1 }));
  pool.position.y = 0.46;
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 10), new THREE.MeshStandardMaterial({ color: '#bfe6ff', emissive: '#8fd3ff', emissiveIntensity: 0.5, transparent: true, opacity: 0.75 }));
  jet.position.y = 1.7;
  fountain.add(pool, jet);
  objects.push(obj('fountain', tr("Fountain"), ['sitBench'], fountain, 0, -0.6, 2.8, 2.8, [0, 1.4]));

  const stall = group(
    box(2.6, 1.0, 1.0, '#ef476f'),
    box(2.7, 0.08, 1.1, '#fefae0', 0, 1.0, 0),
    cyl(0.03, 0.03, 1.2, '#888', -1.2, 1.0, 0, 6),
    cyl(0.03, 0.03, 1.2, '#888', 1.2, 1.0, 0, 6),
    box(2.8, 0.12, 1.2, '#ffd166', 0, 2.2, 0),
    box(1.6, 0.4, 0.08, '#ffffff', 0, 2.35, 0.55),
    sphere(0.16, '#e9a23b', -0.6, 1.2, 0.1),
    box(0.35, 0.15, 0.25, '#8d5524', 0.1, 1.08, 0.1, 0.05),
    cyl(0.08, 0.06, 0.3, '#e63946', 0.7, 1.08, 0.1, 10),
  );
  objects.push(obj('foodStall', tr("Burger & Boba"), ['foodCourt', 'junk'], stall, 5.6, 2.2, 2.6, 1.0, [5.6, 3.3]));

  const table = group(
    cyl(0.6, 0.6, 0.06, '#ffffff', 0, 0.72, 0, 20),
    cyl(0.06, 0.06, 0.72, '#888', 0, 0, 0, 8),
    cyl(0.25, 0.25, 0.45, '#ff9f1c', -0.85, 0, 0, 12),
    cyl(0.25, 0.25, 0.45, '#ff9f1c', 0.85, 0, 0, 12),
    box(0.3, 0.06, 0.2, '#e9c46a', 0.1, 0.78, 0, 0.02),
  );
  objects.push(obj('foodTable', tr("Food Court Table"), ['foodCourt'], table, 3.4, 5.4, 2.2, 1.2, [3.4, 6.6]));

  const benchSeat = group(box(2.0, 0.45, 0.6, '#5e60ce'), box(2.0, 0.08, 0.6, '#7b7fe0', 0, 0.45, 0));
  objects.push(obj('bench', tr("Mall Bench"), ['sitBench'], benchSeat, -4.2, 5.6, 2.0, 0.6, [-4.2, 6.5]));

  return {
    id: 'mall',
    title: tr("Mall"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(0, 0, 6),
    npcSpots: [
      new THREE.Vector3(-2.6, 0, 2.6),
      new THREE.Vector3(2.6, 0, -3),
      new THREE.Vector3(-3, 0, -6.4),
      new THREE.Vector3(1.6, 0, 3),
      new THREE.Vector3(-5, 0, 3.8),
      new THREE.Vector3(6.4, 0, -2),
      new THREE.Vector3(6.6, 0, 6.2),
    ],
    lighting: 'indoor',
    crowd: ['popular', 'party', 'kind'],
    update(t) {
      jet.scale.y = 1 + Math.sin(t * 3) * 0.15;
    },
  };
};
