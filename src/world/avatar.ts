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

function shade(hex: string, k: number) {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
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
    // Body shape differs by gender: broader shoulders vs. a narrower waist and wider hips.
    const female = g === 'female';
    const torso = capsule(0.25 * b, 0.42, l.shirt);
    torso.position.y = 1.18;
    torso.scale.set(female ? 0.84 : 1.1, 1, female ? 0.72 : 0.78);
    const hips = new THREE.Mesh(new THREE.CylinderGeometry((female ? 0.235 : 0.24) * b, (female ? 0.31 : 0.25) * b, 0.2, 14), mat(l.pants));
    hips.position.y = 0.88;
    hips.castShadow = true;
    const shoulder = (female ? 0.29 : 0.36) * b;
    const armL = limb((female ? 0.068 : 0.08) * b, 0.42, l.shirt, -shoulder, 1.4);
    const armR = limb((female ? 0.068 : 0.08) * b, 0.42, l.shirt, shoulder, 1.4);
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
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, female ? 0.016 : 0.012, 6, 12, Math.PI), mat(female ? '#c4506e' : '#8a3b3b'));
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.07, 0.25);
    head.add(smile);
    for (const x of [-0.14, 0.14]) {
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.035, 10), new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.5 }));
      blush.position.set(x, -0.04, 0.245);
      head.add(blush);
    }
    head.add(hair(l));
    const specs = glasses(l);
    if (specs) head.add(specs);
    body.add(legL, legR, hips, torso, armL, armR, head);
    parts = { legL, legR, armL, armR, torso, head };
    if (hero) decorateHero(body, parts, l, g);
  }

  /** Each style has its own silhouette so the choice reads at a glance, even from the overhead camera. */
  function hair(l: Look) {
    const g = new THREE.Group();
    const m = mat(l.hair, { rough: 0.85 });
    const cap = (r: number, cover: number, tilt: number, color = m) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI * cover), color);
      c.rotation.x = tilt;
      c.castShadow = true;
      return c;
    };
    const lump = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m);
      s.position.set(x, y, z);
      s.scale.set(sx, sy, sz);
      s.castShadow = true;
      return s;
    };
    switch (l.hairStyle) {
      case 'buzz': {
        // Close crop: a thin, darker shell that hugs the skull and stops high on the forehead.
        g.add(cap(0.276, 0.42, -0.35, mat(shade(l.hair, 0.75), { rough: 1 })));
        break;
      }
      case 'short': {
        g.add(cap(0.292, 0.5, -0.3));
        for (let i = 0; i < 5; i++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.17, 8), m);
          spike.position.set(-0.14 + i * 0.07, 0.25 - Math.abs(i - 2) * 0.02, 0.1 - Math.abs(i - 2) * 0.03);
          spike.rotation.set(0.5, 0, (2 - i) * 0.25);
          g.add(spike);
        }
        break;
      }
      case 'long': {
        g.add(cap(0.293, 0.55, -0.2));
        g.add(lump(0.24, 0, -0.18, -0.13, 1.18, 1.7, 0.55));
        for (const x of [-0.235, 0.235]) g.add(lump(0.09, x, -0.2, 0.05, 1, 2.6, 0.9));
        g.add(lump(0.12, -0.08, 0.17, 0.2, 1.6, 0.5, 0.6));
        break;
      }
      case 'bun': {
        g.add(cap(0.284, 0.55, -0.15));
        g.add(lump(0.15, 0, 0.32, -0.08));
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 18), mat('#ff6fa8', { rough: 0.5 }));
        band.position.set(0, 0.22, -0.05);
        band.rotation.x = Math.PI / 2 - 0.3;
        g.add(band);
        break;
      }
      case 'curly':
        g.add(cap(0.28, 0.5, -0.25));
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          g.add(lump(0.11, Math.cos(a) * 0.24, 0.08 + Math.sin(i * 2.1) * 0.06, Math.sin(a) * 0.22 - 0.05));
        }
        for (let i = 0; i < 5; i++) g.add(lump(0.11, Math.cos(i * 1.26) * 0.12, 0.27, Math.sin(i * 1.26) * 0.12 - 0.02));
        break;
    }
    return g;
  }

  function glasses(l: Look): THREE.Group | null {
    const kind = l.glasses ?? (l.accessory === 'glasses' ? 'round' : 'none');
    if (kind === 'none') return null;
    const g = new THREE.Group();
    const frame = mat(kind === 'sun' ? '#111111' : '#2b2d42', { rough: 0.3, metal: 0.2 });
    for (const x of [-0.095, 0.095]) {
      if (kind === 'square') {
        for (const [w, h2, dx, dy] of [[0.15, 0.022, 0, 0.055], [0.15, 0.022, 0, -0.055], [0.022, 0.13, -0.066, 0], [0.022, 0.13, 0.066, 0]] as const) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h2, 0.02), frame);
          bar.position.set(x + dx, 0.025 + dy, 0.29);
          g.add(bar);
        }
      } else {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.013, 8, 22), frame);
        rim.position.set(x, 0.025, 0.29);
        g.add(rim);
      }
      if (kind === 'sun') {
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.064, 22), new THREE.MeshStandardMaterial({ color: '#1a1a2a', roughness: 0.1, metalness: 0.6 }));
        lens.position.set(x, 0.025, 0.291);
        g.add(lens);
      }
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.2), frame);
      arm.position.set(Math.sign(x) * 0.25, 0.04, 0.15);
      g.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), frame);
    bridge.position.set(0, 0.04, 0.29);
    g.add(bridge);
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
