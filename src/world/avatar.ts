import * as THREE from 'three';
import { decorateHero, sparkles } from './hero';
import { mat } from './kit';
import type { Gender, Look } from '../sim/types';

export type Pose = 'idle' | 'walk' | 'busy' | 'dance' | 'sit';

export interface Avatar {
  root: THREE.Group;
  setLook(look: Look, gender: Gender): void;
  update(dt: number, t: number, pose: Pose): void;
  /** world-space head position, for speech bubbles */
  head(): THREE.Vector3;
}

function capsule(r: number, len: number, color: string) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat(color, { rough: 0.7 }));
  m.castShadow = true;
  return m;
}

/** Limb whose pivot is at its top so it can swing. */
function limb(r: number, len: number, color: string, x: number, y: number) {
  const pivot = new THREE.Group();
  const m = capsule(r, len, color);
  m.position.y = -len / 2 - r * 0.4;
  pivot.add(m);
  pivot.position.set(x, y, 0);
  return pivot;
}

export function createAvatar(look: Look, gender: Gender, hero = false): Avatar {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  let parts: { legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; torso: THREE.Object3D; head: THREE.Group };

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);
  const sparkle = hero ? sparkles() : null;
  if (sparkle) root.add(sparkle.group);

  function build(l: Look, g: Gender) {
    body.clear();
    const b = l.build;
    const legL = limb(0.12 * b, 0.5, l.pants, -0.13 * b, 0.82);
    const legR = limb(0.12 * b, 0.5, l.pants, 0.13 * b, 0.82);
    const shoeGeo = new THREE.SphereGeometry(0.13, 12, 8);
    for (const leg of [legL, legR]) {
      const shoe = new THREE.Mesh(shoeGeo, mat('#2b2b2b'));
      shoe.scale.set(1, 0.6, 1.4);
      shoe.position.set(0, -0.82, 0.05);
      leg.add(shoe);
    }
    const torso = capsule(0.25 * b, 0.42, l.shirt);
    torso.position.y = 1.18;
    torso.scale.set(1, 1, 0.75);
    if (g === 'female') torso.scale.set(0.92, 1, 0.75);
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * b, 0.26 * b, 0.2, 14), mat(l.pants));
    hips.position.y = 0.88;
    hips.castShadow = true;
    const armL = limb(0.075 * b, 0.42, l.shirt, -0.33 * b, 1.4);
    const armR = limb(0.075 * b, 0.42, l.shirt, 0.33 * b, 1.4);
    for (const arm of [armL, armR]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat(l.skin));
      hand.position.y = -0.6;
      arm.add(hand);
    }
    const head = new THREE.Group();
    head.position.y = 1.78;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 18), mat(l.skin, { rough: 0.6 }));
    skull.castShadow = true;
    skull.scale.set(1, 1.05, 0.95);
    head.add(skull);
    const eyeGeo = new THREE.SphereGeometry(0.035, 8, 6);
    for (const x of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(eyeGeo, mat('#1b1b1b', { rough: 0.3 }));
      eye.userData.basicEye = true;
      eye.position.set(x, 0.03, 0.245);
      head.add(eye);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), mat('#8a3b3b'));
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.07, 0.25);
    head.add(smile);
    for (const x of [-0.14, 0.14]) {
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.035, 10), new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.5 }));
      blush.position.set(x, -0.04, 0.245);
      head.add(blush);
    }
    head.add(hair(l));
    body.add(legL, legR, hips, torso, armL, armR, head);
    parts = { legL, legR, armL, armR, torso, head };
    if (hero) decorateHero(body, parts, l, g);
  }

  function hair(l: Look) {
    const g = new THREE.Group();
    const m = mat(l.hair, { rough: 0.9 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), m);
    cap.rotation.x = -0.25;
    cap.position.y = 0.02;
    cap.castShadow = true;
    switch (l.hairStyle) {
      case 'buzz':
        cap.scale.setScalar(0.98);
        g.add(cap);
        break;
      case 'short':
        g.add(cap);
        break;
      case 'long': {
        g.add(cap);
        const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.35, 4, 12), m);
        back.position.set(0, -0.22, -0.12);
        back.scale.set(1.15, 1, 0.6);
        back.castShadow = true;
        g.add(back);
        break;
      }
      case 'bun': {
        g.add(cap);
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), m);
        bun.position.set(0, 0.25, -0.14);
        g.add(bun);
        break;
      }
      case 'curly':
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const c = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), m);
          c.position.set(Math.cos(a) * 0.22, 0.12 + Math.sin(i * 2.1) * 0.05, Math.sin(a) * 0.2 - 0.04);
          g.add(c);
        }
        g.add(cap);
        break;
    }
    return g;
  }

  build(look, gender);

  return {
    root,
    setLook: build,
    head: () => parts.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.45, 0)),
    update(_dt, t, pose) {
      sparkle?.update(t);
      const p = parts;
      let swing = 0;
      let bob = 0;
      p.armL.rotation.set(0, 0, 0.08);
      p.armR.rotation.set(0, 0, -0.08);
      body.rotation.set(0, 0, 0);
      body.position.y = 0;
      p.head.rotation.set(0, 0, 0);
      switch (pose) {
        case 'walk':
          swing = Math.sin(t * 9) * 0.6;
          bob = Math.abs(Math.sin(t * 9)) * 0.05;
          break;
        case 'busy':
          p.armL.rotation.x = -0.9 + Math.sin(t * 5) * 0.15;
          p.armR.rotation.x = -0.9 - Math.sin(t * 5) * 0.15;
          p.head.rotation.x = 0.2;
          break;
        case 'dance':
          bob = Math.abs(Math.sin(t * 6)) * 0.12;
          p.armL.rotation.z = 2.4 + Math.sin(t * 6) * 0.4;
          p.armR.rotation.z = -2.4 + Math.cos(t * 6) * 0.4;
          body.rotation.y = Math.sin(t * 3) * 0.5;
          break;
        case 'sit':
          body.position.y = -0.35;
          p.legL.rotation.x = -1.4;
          p.legR.rotation.x = -1.4;
          break;
        case 'idle':
          bob = Math.sin(t * 2) * 0.01;
          p.head.rotation.y = Math.sin(t * 0.7) * 0.25;
          break;
      }
      if (pose !== 'sit') {
        p.legL.rotation.x = swing;
        p.legR.rotation.x = -swing;
      }
      if (pose === 'walk') {
        p.armL.rotation.x = -swing * 0.8;
        p.armR.rotation.x = swing * 0.8;
      }
      body.position.y += bob;
    },
  };
}
