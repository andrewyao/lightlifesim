import * as THREE from 'three';
import { tr } from '../../i18n';
import { backWalls, box, cyl, floor, group, lamp, obj, plant, rug, sphere } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

/** A row of pews facing the front (-z). */
function pews(w: number, rows: number) {
  const g = new THREE.Group();
  for (let r = 0; r < rows; r++) {
    const z = -((rows - 1) * 1.1) / 2 + r * 1.1;
    g.add(box(w, 0.1, 0.5, '#8a5a3b', 0, 0.45, z), box(w, 0.7, 0.1, '#6e4529', 0, 0.45, z + 0.28), box(0.1, 0.9, 0.6, '#5a3820', -w / 2, 0, z), box(0.1, 0.9, 0.6, '#5a3820', w / 2, 0, z));
  }
  return g;
}

/** Stained-glass window: a grid of colored panes in a dark frame. */
function stainedGlass(w: number, h: number) {
  const g = new THREE.Group();
  const colors = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#9b5de5'];
  g.add(box(w + 0.2, h + 0.2, 0.06, '#3a2a1a'));
  const cols = 3;
  const rowsN = 4;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rowsN; j++) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w / cols - 0.06, h / rowsN - 0.06), new THREE.MeshStandardMaterial({ color: colors[(i + j * 2) % colors.length], emissive: colors[(i + j * 2) % colors.length], emissiveIntensity: 0.55 }));
      pane.position.set(-w / 2 + (i + 0.5) * (w / cols), 0.1 + (j + 0.5) * (h / rowsN), 0.04);
      g.add(pane);
    }
  return g;
}

export const buildChurch: SceneBuilder = () => {
  const half = 8;
  const root = new THREE.Group();
  root.add(floor(half, '#c9a27a', '#bb946b', 2), backWalls(half, '#f3ead8', 3.8, '#a47a52'));
  root.add(rug(1.8, 9, '#8b2635', 0, -1.4));

  const glassN1 = stainedGlass(1.4, 1.8);
  glassN1.position.set(-4.6, 1.2, -half + 0.05);
  const glassN2 = stainedGlass(1.4, 1.8);
  glassN2.position.set(4.6, 1.2, -half + 0.05);
  const glassW = stainedGlass(1.4, 1.8);
  glassW.rotation.y = Math.PI / 2;
  glassW.position.set(-half + 0.05, 1.2, -3);
  // A simple wooden cross above the stage.
  const cross = group(box(0.22, 1.5, 0.08, '#7a5236'), box(0.9, 0.22, 0.08, '#7a5236', 0, 0.9, 0));
  cross.position.set(0, 1.9, -half + 0.08);
  root.add(glassN1, glassN2, glassW, cross);
  root.add(plant(7.2, -7.2), plant(-7.2, 7.2, 0.9), plant(7.2, 3.2, 0.8), lamp(6.9, -2.6, '#ffe2a8', 1.8));

  const objects: SceneObject[] = [];

  const stage = group(
    box(5, 0.4, 2, '#7a5236'),
    box(1.2, 1.0, 0.6, '#f3ead8', 0, 0.4, -0.2),
    box(1.3, 0.08, 0.7, '#d4af37', 0, 1.4, -0.2),
    cyl(0.08, 0.1, 0.5, '#d4af37', -1.6, 0.4, -0.4, 10),
    sphere(0.12, '#ffe58a', -1.6, 1.0, -0.4),
    cyl(0.08, 0.1, 0.5, '#d4af37', 1.6, 0.4, -0.4, 10),
    sphere(0.12, '#ffe58a', 1.6, 1.0, -0.4),
  );
  objects.push(obj('stage', tr('Choir Stage'), ['sing', 'reflect'], stage, 0, -6.6, 5, 2, [0, -4.9]));

  objects.push(obj('pewsL', tr('Pews'), ['reflect', 'sing'], pews(3.4, 3), -3.6, -2.2, 3.6, 3.2));
  objects.push(obj('pewsR', tr('Pews'), ['reflect', 'sing'], pews(3.4, 3), 3.6, -2.2, 3.6, 3.2));

  const meal = group(
    box(3.6, 0.08, 1.2, '#e8e2d4', 0, 0.78, 0),
    box(0.1, 0.78, 1.0, '#9a9a9a', -1.6, 0, 0),
    box(0.1, 0.78, 1.0, '#9a9a9a', 1.6, 0, 0),
    cyl(0.26, 0.26, 0.4, '#b8b8c8', -1.0, 0.86, -0.1, 16),
    cyl(0.26, 0.26, 0.4, '#b8b8c8', -0.3, 0.86, -0.1, 16),
    box(0.6, 0.12, 0.4, '#f4a261', 0.6, 0.86, 0, 0.03),
    box(0.4, 0.3, 0.3, '#e9c46a', 1.3, 0.86, -0.1, 0.03),
  );
  objects.push(obj('mealTable', tr('Community Meal Table'), ['serveMeals'], meal, -4.6, 4.4, 3.6, 1.2));

  const donation = group(box(0.8, 0.9, 0.8, '#8b5a2b'), box(0.5, 0.05, 0.08, '#2b2b2b', 0, 0.9, 0), box(0.7, 0.35, 0.05, '#2a9d8f', 0, 0.45, 0.42, 0.02));
  objects.push(obj('donation', tr('Food Drive Box'), ['donate'], donation, 2.2, 2.8, 0.8, 0.8));

  const kids = group(
    rug(3, 2.2, '#8ecae6'),
    box(0.4, 0.4, 0.4, '#e63946', -0.9, 0, -0.4),
    box(0.4, 0.4, 0.4, '#ffd166', -0.4, 0, -0.5),
    box(0.4, 0.4, 0.4, '#06d6a0', -0.65, 0.4, -0.45),
    sphere(0.25, '#f15bb5', 0.8, 0.25, 0.2),
    box(1.0, 0.5, 0.6, '#ffadad', 0.7, 0, -0.6),
  );
  objects.push(obj('kidsCorner', tr('Kids’ Corner'), ['mentorKids'], kids, 5.2, 5.0, 3, 2.2));

  const sofa = group(box(1.0, 0.5, 2.6, '#7a9e7e'), box(0.3, 0.7, 2.6, '#6a8c6e', -0.35, 0.3, 0), box(1.0, 0.75, 0.3, '#6a8c6e', 0, 0, -1.2), box(1.0, 0.75, 0.3, '#6a8c6e', 0, 0, 1.2));
  objects.push(obj('seniors', tr('Seniors’ Sofa'), ['visitElders'], sofa, -6.9, 0.6, 1.0, 2.6, [-5.8, 0.6]));

  return {
    id: 'church',
    title: tr('Church'),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(0, 0, 6.6),
    npcSpots: [new THREE.Vector3(0, 0, -3), new THREE.Vector3(-1, 0, 2.5), new THREE.Vector3(1.2, 0, 1.0), new THREE.Vector3(4.0, 0, 1.5), new THREE.Vector3(-3, 0, 2.6), new THREE.Vector3(6, 0, 2.6), new THREE.Vector3(-1.2, 0, -4.4)],
    lighting: 'indoor',
    crowd: ['kind', 'mentor', 'studious', 'popular'],
  };
};
