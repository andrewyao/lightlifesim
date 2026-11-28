import { tr } from '../../i18n';
import * as THREE from 'three';
import { box, cyl, grass, group, mat, obj, sphere, tree } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

function path(w: number, d: number, x: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat('#e8d3a6', { rough: 1 }));
  m.position.set(x, 0.02, z);
  m.receiveShadow = true;
  return m;
}

function bench() {
  return group(
    box(1.8, 0.08, 0.5, '#b0703f', 0, 0.42, 0),
    box(1.8, 0.4, 0.08, '#b0703f', 0, 0.55, -0.24),
    box(0.1, 0.42, 0.45, '#3d3d3d', -0.75, 0, 0),
    box(0.1, 0.42, 0.45, '#3d3d3d', 0.75, 0, 0),
  );
}

function duck(body: string) {
  const g = group(
    sphere(0.22, body, 0, 0.1, 0),
    sphere(0.13, body === '#ffffff' ? '#ffffff' : '#2e7d4f', 0.2, 0.32, 0),
    box(0.14, 0.05, 0.08, '#ff9f1c', 0.36, 0.3, 0, 0.02),
  );
  g.children[0].scale.set(1.3, 0.8, 1);
  return g;
}

export const buildPark: SceneBuilder = () => {
  const half = 10;
  const root = new THREE.Group();
  root.add(grass(half, '#86c96b'));

  // footpaths: a main north/south walk and an east/west cross path
  root.add(path(1.6, 20, 1.2, 0), path(20, 1.4, 0, 1.6), path(1.4, 6, 6.5, -4.5));

  // trees around the edge and beyond the walkable area
  const ring: [number, number, number, string][] = [
    [-9.3, -9.3, 1.1, '#4fa35f'], [-2.5, -9.6, 0.9, '#5fb86a'], [9.3, -9.3, 1.0, '#6bbf59'], [-9.4, 7.6, 1.0, '#4fa35f'],
    [9.4, 8.6, 0.9, '#5fb86a'], [-12, -2, 1.3, '#4fa35f'], [12.5, 2, 1.2, '#6bbf59'], [-6, -12.5, 1.3, '#5fb86a'],
    [5, -12.5, 1.4, '#4fa35f'], [-12.5, 9, 1.1, '#6bbf59'], [12, -8, 1.2, '#5fb86a'], [-9.4, -0.5, 0.8, '#e4a3c8'],
  ];
  for (const [x, z, s, c] of ring) root.add(tree(x, z, s, c));

  // flower beds
  const petals = ['#ff6f91', '#ffc75f', '#f9f871', '#c34a36', '#b39cd0'];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const x = -6.5 + Math.cos(a) * 1.0 + (i % 2) * 0.3;
    const z = 7.6 + Math.sin(a) * 0.6;
    root.add(cyl(0.02, 0.02, 0.25, '#3d8b4f', x, 0, z, 5), sphere(0.11, petals[i % petals.length], x, 0.3, z));
  }

  // lamp posts (no lights; daytime)
  for (const [x, z] of [[2.4, 5.5], [-0.2, -5.5], [8.6, 0.6]] as const)
    root.add(cyl(0.06, 0.08, 2.6, '#33415c', x, 0, z, 8), sphere(0.2, '#fff4c2', x, 2.75, z));

  const objects: SceneObject[] = [];

  const pondR = 2.3;
  const pond = group(cyl(pondR + 0.25, pondR + 0.35, 0.14, '#a89f91', 0, 0, 0, 28));
  const water = new THREE.Mesh(new THREE.CylinderGeometry(pondR, pondR, 0.06, 28), mat('#4aa3df', { rough: 0.15, metal: 0.1, emissive: '#2d7fbf', ei: 0.15 }));
  water.position.y = 0.12;
  pond.add(water);
  for (const [a, s] of [[0.5, 0.35], [2.2, 0.28], [4.1, 0.3]] as const) {
    const pad = cyl(s, s, 0.02, '#5cb85c', Math.cos(a) * 1.4, 0.15, Math.sin(a) * 1.4, 12);
    pond.add(pad);
  }
  for (const [a, s] of [[1.2, 0.3], [3.4, 0.25], [5.4, 0.35]] as const)
    pond.add(sphere(s, '#9e9e9e', Math.cos(a) * (pondR + 0.3), 0.12, Math.sin(a) * (pondR + 0.3)));
  const ducks = [duck('#ffffff'), duck('#8d6e63'), duck('#ffffff'), duck('#a1887f')];
  for (const d of ducks) pond.add(d);
  objects.push(obj('pond', tr("Duck Pond"), ['feedDucks'], pond, -4.2, -4.2, 5.4, 5.4, [-4.2, -0.9]));

  objects.push(obj('benchPond', tr("Bench"), ['sitBench'], bench(), 3.6, -2.6, 1.8, 0.6, [3.6, -1.7]));
  const b2 = bench();
  objects.push(obj('benchGarden', tr("Garden Bench"), ['sitBench'], b2, -4.6, 4.4, 1.8, 0.6, [-4.6, 5.3]));

  const sign = group(
    cyl(0.05, 0.05, 1.5, '#6d4c41', 0, 0, 0, 8),
    box(0.9, 0.5, 0.06, '#2e7d4f', 0, 1.2, 0.05),
    box(0.7, 0.1, 0.07, '#ffffff', 0, 1.45, 0.06, 0.02),
    box(0.3, 0.1, 0.07, '#ffd166', 0.15, 1.28, 0.06, 0.02),
  );
  objects.push(obj('jogTrail', tr("Jogging Trail"), ['jog'], sign, 7.6, 4.4, 0.5, 0.4, [7.6, 5.3]));

  const cleanup = group(
    cyl(0.32, 0.28, 0.9, '#2e7d32', -0.5, 0, 0, 14),
    cyl(0.32, 0.28, 0.9, '#1565c0', 0.25, 0, 0, 14),
    box(0.5, 0.6, 0.4, '#f4a261', 0.85, 0, 0),
    box(1.8, 0.5, 0.06, '#ffffff', 0, 1.2, -0.3),
    box(1.4, 0.14, 0.07, '#2e7d32', 0, 1.38, -0.28, 0.02),
    cyl(0.03, 0.03, 1.7, '#555', -0.85, 0, -0.3, 6),
    cyl(0.03, 0.03, 1.7, '#555', 0.85, 0, -0.3, 6),
  );
  objects.push(obj('cleanup', tr("Volunteer Cleanup"), ['volunteer'], cleanup, 7, -7.6, 2.0, 0.9, [7, -6.4]));

  const court = group(box(3.6, 0.03, 3.6, '#d77a61', 0, 0, 2.2, 0.01), box(1.6, 0.04, 1.4, '#e9c46a', 0, 0, 1.0, 0.01));
  const hoop = group(
    cyl(0.07, 0.09, 3.0, '#33415c', 0, 0, -0.1, 10),
    box(1.5, 1.0, 0.08, '#ffffff', 0, 2.6, 0.0),
    box(0.5, 0.4, 0.09, '#e63946', 0, 2.7, 0.0, 0.01),
  );
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 6, 16), mat('#ff6b35'));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 2.75, 0.32);
  hoop.add(rim, court);
  objects.push(obj('hoop', tr("Basketball Hoop"), ['basketball'], hoop, 4, -9.4, 1.6, 0.6, [4, -7.2]));

  const ducksPhase = ducks.map((_, i) => (i / ducks.length) * Math.PI * 2);
  const update = (t: number) => {
    ducks.forEach((d, i) => {
      const r = 1.1 + (i % 2) * 0.6;
      const a = ducksPhase[i] + t * (0.25 + i * 0.04) * (i % 2 ? -1 : 1);
      d.position.set(Math.cos(a) * r, 0.12 + Math.sin(t * 2.2 + i) * 0.03, Math.sin(a) * r);
      d.rotation.y = -a + (i % 2 ? Math.PI / 2 : -Math.PI / 2);
      d.rotation.z = Math.sin(t * 2.2 + i) * 0.08;
    });
  };
  update(0);

  return {
    id: 'park',
    title: tr("Park"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(1.2, 0, 8),
    npcSpots: [
      new THREE.Vector3(3, 0, 4),
      new THREE.Vector3(-2.6, 0, 6),
      new THREE.Vector3(6, 0, 1),
      new THREE.Vector3(-7.4, 0, 1.6),
      new THREE.Vector3(0, 0, -2.4),
      new THREE.Vector3(5.2, 0, -5),
      new THREE.Vector3(-0.6, 0, -7.6),
    ],
    lighting: 'day',
    crowd: ['sporty', 'kind', 'mentor', 'troubled'],
    update,
  };
};
