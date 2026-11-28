import * as THREE from 'three';
import { mat } from './kit';
import type { Gender, Look } from '../sim/types';

export interface HeroParts {
  legL: THREE.Group;
  legR: THREE.Group;
  head: THREE.Group;
}

const sphere = (r: number, color: string, x: number, y: number, z: number, opts: Parameters<typeof mat>[1] = {}) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(color, opts));
  m.position.set(x, y, z);
  return m;
};
const block = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, { rough: 0.6 }));
  m.position.set(x, y, z);
  return m;
};

/** Accent: the shirt's hue rotated halfway round the wheel, bright enough to pop. */
export function accentFor(shirt: string): string {
  const c = new THREE.Color(shirt);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return `#${new THREE.Color().setHSL((hsl.h + 0.5) % 1, Math.max(0.65, hsl.s), 0.6).getHexString()}`;
}

function lighter(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return `#${new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(0.85, hsl.l + amt)).getHexString()}`;
}

function face(head: THREE.Group, l: Look, g: Gender) {
  head.children.filter((c) => c.userData.basicEye).forEach((c) => c.removeFromParent());
  const iris = l.eyes ?? '#5b3a1e';
  for (const side of [-1, 1]) {
    const x = side * 0.095;
    const white = sphere(0.062, '#ffffff', x, 0.025, 0.222, { rough: 0.3 });
    white.scale.z = 0.55;
    head.add(white, sphere(0.04, iris, x, 0.02, 0.252, { rough: 0.25 }), sphere(0.021, '#111111', x, 0.02, 0.27, { rough: 0.2 }));
    head.add(sphere(0.013, '#ffffff', x + 0.016, 0.042, 0.279, { emissive: '#ffffff', ei: 1 }));
    const brow = block(0.09, 0.02, 0.025, l.hair, x, 0.115, 0.245);
    brow.rotation.z = -side * 0.14;
    head.add(brow);
    if (g === 'female') {
      const lash = block(0.085, 0.016, 0.02, '#1b1b1b', x + side * 0.01, 0.07, 0.262);
      lash.rotation.z = side * 0.22;
      head.add(lash);
    }
    const ear = sphere(0.06, l.skin, side * 0.262, 0, 0);
    ear.scale.set(0.45, 1, 0.8);
    head.add(ear);
  }
  head.add(sphere(0.03, l.skin, 0, -0.02, 0.27, { rough: 0.5 }));
  const hl = lighter(l.hair, 0.18);
  if (l.hairStyle !== 'buzz') {
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), mat(hl, { rough: 0.6 }));
    sweep.scale.set(1.25, 0.55, 0.9);
    sweep.position.set(0.04, 0.2, 0.1);
    sweep.rotation.set(0.5, 0, -0.25);
    head.add(sweep);
  }
}

function outfit(body: THREE.Group, parts: HeroParts, l: Look, accent: string) {
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 20), mat('#ffffff', { rough: 0.6 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.256 * l.build, 0.256 * l.build, 0.07, 20), mat(accent, { rough: 0.5 }));
  stripe.scale.z = 0.76;
  stripe.position.y = 1.25;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255 * l.build, 0.255 * l.build, 0.05, 20), mat('#2a2a2a', { rough: 0.4 }));
  belt.position.y = 0.98;
  const buckle = block(0.07, 0.05, 0.02, '#ffd84d', 0, 0.98, 0.255 * l.build);
  (buckle.material as THREE.MeshStandardMaterial) = mat('#ffd84d', { metal: 0.8, rough: 0.25 });
  body.add(collar, stripe, belt, buckle);
  for (const leg of [parts.legL, parts.legR]) {
    const sole = block(0.22, 0.05, 0.34, '#ffffff', 0, -0.9, 0.05);
    const lace = block(0.12, 0.03, 0.12, accent, 0, -0.78, 0.13);
    leg.add(sole, lace);
  }
}

function accessory(body: THREE.Group, head: THREE.Group, l: Look, accent: string) {
  const dark = '#2b2d42';
  switch (l.accessory ?? 'backpack') {
    case 'backpack': {
      const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.2, 4, 12), mat(accent, { rough: 0.6 }));
      pack.scale.set(1.1, 1, 0.55);
      pack.position.set(0, 1.2, -0.27);
      const pocket = block(0.22, 0.14, 0.06, lighter(accent, 0.15), 0, 1.08, -0.37);
      body.add(pack, pocket);
      for (const x of [-0.13, 0.13]) body.add(block(0.05, 0.5, 0.04, dark, x, 1.25, 0.17));
      break;
    }
    case 'headphones': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24, Math.PI), mat(dark, { rough: 0.4 }));
      band.position.y = 0.02;
      band.rotation.y = Math.PI / 2;
      head.add(band);
      for (const s of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 16), mat(accent, { rough: 0.4 }));
        cup.rotation.z = Math.PI / 2;
        cup.position.set(s * 0.29, 0.0, 0);
        head.add(cup);
      }
      break;
    }
    case 'cap': {
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.295, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(accent, { rough: 0.6 }));
      top.position.y = 0.06;
      const brim = block(0.34, 0.03, 0.22, accent, 0, 0.08, 0.3);
      head.add(top, brim, sphere(0.03, '#ffffff', 0, 0.355, 0));
      break;
    }
    case 'glasses': {
      for (const x of [-0.095, 0.095]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20), mat(dark, { rough: 0.3 }));
        rim.position.set(x, 0.025, 0.29);
        head.add(rim);
      }
      head.add(block(0.06, 0.015, 0.015, dark, 0, 0.035, 0.29));
      break;
    }
    case 'none':
      break;
  }
}

/** Soft warm rim around the big shapes (inverted hull), so the player reads at a glance. */
function outline(body: THREE.Group) {
  const rim = new THREE.MeshBasicMaterial({ color: '#fff1b8', side: THREE.BackSide });
  const targets: THREE.Mesh[] = [];
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.rim) return;
    o.geometry.computeBoundingSphere();
    if ((o.geometry.boundingSphere?.radius ?? 0) > 0.1) targets.push(o);
  });
  for (const m of targets) {
    const hull = new THREE.Mesh(m.geometry, rim);
    hull.scale.setScalar(1.08);
    hull.userData.rim = true;
    m.add(hull);
  }
}

/** Adds the player-only details. Call after the base avatar is built. */
export function decorateHero(body: THREE.Group, parts: HeroParts, l: Look, g: Gender) {
  const accent = accentFor(l.shirt);
  face(parts.head, l, g);
  outfit(body, parts, l, accent);
  accessory(body, parts.head, l, accent);
  outline(body);
}

/** Three little glowing sparkles orbiting the player. */
export function sparkles(): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group();
  const gem = new THREE.OctahedronGeometry(0.085);
  const m = new THREE.MeshStandardMaterial({ color: '#ffe58a', emissive: '#ffcf3d', emissiveIntensity: 2 });
  const bits = [0, 1, 2].map(() => new THREE.Mesh(gem, m));
  group.add(...bits);
  return {
    group,
    update(t) {
      bits.forEach((b, i) => {
        const a = t * 1.2 + (i * Math.PI * 2) / 3;
        b.position.set(Math.cos(a) * 0.6, 1.1 + Math.sin(t * 2 + i) * 0.35, Math.sin(a) * 0.6);
        b.rotation.y = t * 3;
        b.scale.setScalar(0.7 + Math.sin(t * 4 + i * 2) * 0.3);
      });
    },
  };
}
