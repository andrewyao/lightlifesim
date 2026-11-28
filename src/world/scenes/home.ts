import { tr } from '../../i18n';
import * as THREE from 'three';
import { backWalls, box, cyl, floor, group, lamp, obj, plant, rug, sphere, windowOn } from '../kit';
import type { SceneBuilder, SceneObject } from './types';

export const buildHome: SceneBuilder = ({ ownedItems }) => {
  const half = 7;
  const root = new THREE.Group();
  root.add(floor(half, '#e9d6b9', '#dcc5a3', 1.75), backWalls(half, '#f6c7a8', 3.2, '#fff4e6'));
  root.add(windowOn('north', half, -2.5), windowOn('north', half, 3), windowOn('west', half, 1.5));
  root.add(rug(4, 3, '#7aa6d8', 1, 1.5), plant(-6.3, -6.3), plant(6.2, -6.3, 0.8), lamp(-6.2, 3.5));

  const objects: SceneObject[] = [];
  const comfy = ownedItems.includes('comfyBed');

  const bed = group(
    box(2.2, 0.45, 3, comfy ? '#6b4f9e' : '#8b6a4e'),
    box(2.0, 0.3, 2.8, comfy ? '#efe7ff' : '#f3efe6', 0, 0.45, 0.05),
    box(2.0, 0.22, 1.9, comfy ? '#9b7fd4' : '#6fa8dc', 0, 0.72, 0.5),
    box(1.6, 0.25, 0.55, '#ffffff', 0, 0.75, -1.0),
    box(2.2, 1.2, 0.2, comfy ? '#4b3570' : '#6e523b', 0, 0, -1.5),
  );
  objects.push(obj('bed', comfy ? tr("Comfy Bed") : tr("Bed"), ['nap', 'scroll'], bed, -4.8, -4.8, 2.2, 3.2, [-3.3, -4.4]));

  const kitchen = group(
    box(3.4, 0.95, 0.9, '#f4f1ea'),
    box(3.5, 0.08, 1.0, '#5b6270', 0, 0.95, 0),
    box(1.0, 2.1, 0.9, '#dfe6ee', 2.2, 0, 0),
    cyl(0.18, 0.18, 0.05, '#bbb', -0.8, 1.03, 0),
    cyl(0.18, 0.18, 0.05, '#bbb', -0.3, 1.03, 0),
    box(0.06, 0.5, 0.06, '#999', 2.65, 1.1, 0.46),
  );
  objects.push(obj('kitchen', tr("Kitchen"), ['eat', 'junk'], kitchen, 1.5, -6.3, 4.4, 1.0));

  const shower = group(
    box(1.5, 0.15, 1.5, '#ffffff'),
    box(1.5, 2.3, 0.08, '#cfe8ff', 0, 0.15, 0.71),
    cyl(0.03, 0.03, 2.2, '#c0c0c0', -0.6, 0.15, -0.6),
    sphere(0.14, '#c0c0c0', -0.45, 2.25, -0.55),
  );
  (shower.children[1] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.35 });
  objects.push(obj('shower', tr("Shower"), ['shower'], shower, -6.0, 4.8, 1.5, 1.5, [-4.8, 4.8]));

  const desk = group(
    box(2.0, 0.08, 1.0, '#a9774f', 0, 0.75, 0),
    box(0.08, 0.75, 0.9, '#8a5f3e', -0.9, 0, 0),
    box(0.08, 0.75, 0.9, '#8a5f3e', 0.9, 0, 0),
    box(0.5, 0.06, 0.35, '#f5f5f5', -0.4, 0.83, 0.1),
    box(0.25, 0.3, 0.2, '#e85d75', 0.6, 0.83, -0.2),
    box(0.6, 0.9, 0.6, '#3b4a6b', 0, 0, 0.9),
  );
  objects.push(obj('desk', tr("Study Desk"), ['homework', 'callFamily'], desk, 5.4, -3.0, 2.0, 1.2, [5.4, -1.6]));

  const couch = group(
    box(2.8, 0.5, 1.0, '#5aa17f'),
    box(2.8, 0.7, 0.3, '#4c8c6d', 0, 0.3, -0.4),
    box(0.3, 0.75, 1.0, '#4c8c6d', -1.3, 0, 0),
    box(0.3, 0.75, 1.0, '#4c8c6d', 1.3, 0, 0),
    box(0.6, 0.15, 0.6, '#ffd166', -0.6, 0.5, 0.05),
  );
  objects.push(obj('couch', tr("Couch"), ['videoGames', 'scroll', 'callFamily'], couch, 1.0, 1.0, 2.8, 1.0, [1.0, 2.2]));

  if (ownedItems.includes('tv')) {
    const tv = group(box(1.6, 0.5, 0.5, '#333'), box(2.4, 1.3, 0.1, '#111', 0, 0.55, 0));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.15), new THREE.MeshStandardMaterial({ color: '#5fd3ff', emissive: '#3aa0ff', emissiveIntensity: 0.7 }));
    screen.position.set(0, 1.2, 0.06);
    tv.add(screen);
    objects.push(obj('tv', tr("Big TV"), ['watchTv', 'videoGames'], tv, 1.0, 4.6, 2.4, 0.6, [1.0, 2.9]));
    tv.rotation.y = Math.PI;
  }
  if (ownedItems.includes('bookshelf')) {
    const shelf = group(box(1.8, 2.2, 0.5, '#7a5236'));
    const colors = ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ab17d'];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) shelf.add(box(0.2, 0.5, 0.35, colors[(i + r) % 6], -0.6 + i * 0.24, 0.2 + r * 0.68, 0.1, 0.02));
    objects.push(obj('bookshelf', tr("Bookshelf"), ['read'], shelf, -6.6, -0.8, 0.5, 1.8, [-5.6, -0.8]));
    shelf.rotation.y = Math.PI / 2;
  }
  if (ownedItems.includes('treadmill')) {
    const tm = group(box(0.9, 0.2, 2.0, '#333'), box(0.7, 0.04, 1.8, '#555', 0, 0.2, 0), box(0.08, 1.2, 0.08, '#777', -0.4, 0, -0.9), box(0.08, 1.2, 0.08, '#777', 0.4, 0, -0.9), box(0.9, 0.3, 0.25, '#e63946', 0, 1.2, -0.9));
    objects.push(obj('treadmill', tr("Treadmill"), ['treadmill'], tm, 5.6, 3.5, 0.9, 2.0, [4.4, 3.5]));
  }
  if (ownedItems.includes('computer')) {
    const pc = group(box(0.9, 0.6, 0.08, '#222', 0, 0.83, -0.3));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshStandardMaterial({ color: '#9be7ff', emissive: '#59c3ff', emissiveIntensity: 0.6 }));
    scr.position.set(0, 1.13, -0.25);
    pc.add(scr);
    pc.position.set(5.4, 0, -3.0);
    root.add(pc);
    const deskObj = objects.find((o) => o.id === 'desk')!;
    deskObj.actions.push('onlineCourse', 'videoGames');
  }
  if (ownedItems.includes('mirror')) {
    const mirror = group(box(1.0, 1.9, 0.1, '#d4af37'));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.7), new THREE.MeshStandardMaterial({ color: '#dfefff', metalness: 0.9, roughness: 0.05 }));
    glass.position.set(0, 0.95, 0.06);
    mirror.add(glass);
    objects.push(obj('mirror', tr("Mirror"), ['groom', 'practiceSpeech'], mirror, -2.0, -6.8, 1.0, 0.2, [-2.0, -5.9]));
  } else {
    objects.find((o) => o.id === 'shower')!.actions.push('groom');
  }

  return {
    id: 'home',
    title: tr("Home"),
    root,
    objects,
    half,
    spawn: new THREE.Vector3(3, 0, 4),
    npcSpots: [new THREE.Vector3(-1, 0, 3)],
    lighting: 'indoor',
    crowd: [],
  };
};
