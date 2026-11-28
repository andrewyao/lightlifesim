import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../../sim/actions';
import { SCENES } from './index';
import type { BuiltScene } from './types';

type Pt = { x: number; z: number };
type Rect = BuiltScene['objects'][number]['footprint'];

const inside = (p: Pt, f: Rect, grow: number) =>
  Math.abs(p.x - f.x) < f.w / 2 + grow && Math.abs(p.z - f.z) < f.d / 2 + grow;

const overlaps = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;

/** BFS over a fine grid of cells an avatar of radius `r` can stand on. */
function reachable(s: BuiltScene, r: number, step = 0.1) {
  const n = Math.floor((s.half * 2) / step) + 1;
  const at = (i: number) => -s.half + i * step;
  const free = (i: number, j: number) => {
    const p = { x: at(i), z: at(j) };
    return Math.abs(p.x) <= s.half - r && Math.abs(p.z) <= s.half - r && !s.objects.some((o) => inside(p, o.footprint, r));
  };
  const cell = (p: Pt) => [Math.round((p.x + s.half) / step), Math.round((p.z + s.half) / step)] as const;
  const seen = new Uint8Array(n * n);
  const [si, sj] = cell(s.spawn);
  const queue = [[si, sj]];
  seen[si * n + sj] = 1;
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n || seen[a * n + b] || !free(a, b)) continue;
      seen[a * n + b] = 1;
      queue.push([a, b]);
    }
  }
  return (p: Pt) => {
    const [i, j] = cell(p);
    return seen[i * n + j] === 1;
  };
}

describe.each(Object.entries(SCENES))('%s scene', (key, build) => {
  const s = build({ ownedItems: [], age: 16 });
  const shrink = -0.05;

  it('matches its key and declares bounds', () => {
    expect(s.id).toBe(key);
    expect(s.half).toBeGreaterThanOrEqual(7);
    expect(s.half).toBeLessThanOrEqual(10);
  });

  it('has unique ids and only known actions', () => {
    const ids = s.objects.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of s.objects) {
      expect(o.actions.length, o.id).toBeGreaterThan(0);
      for (const a of o.actions) expect(ACTIONS[a], `${o.id}:${a}`).toBeDefined();
      expect(o.mesh.userData.objectId).toBe(o.id);
    }
  });

  it('keeps footprints in bounds and apart', () => {
    for (const o of s.objects) {
      const f = o.footprint;
      expect(Math.abs(f.x) + f.w / 2, o.id).toBeLessThanOrEqual(s.half + 1e-6);
      expect(Math.abs(f.z) + f.d / 2, o.id).toBeLessThanOrEqual(s.half + 1e-6);
    }
    for (let i = 0; i < s.objects.length; i++)
      for (let j = i + 1; j < s.objects.length; j++)
        expect(overlaps(s.objects[i].footprint, s.objects[j].footprint), `${s.objects[i].id} x ${s.objects[j].id}`).toBe(false);
  });

  it('builds meshes that sit on their footprints and inside the room', () => {
    for (const o of s.objects) {
      o.mesh.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(o.mesh);
      const f = o.footprint;
      expect(b.min.x, o.id).toBeGreaterThanOrEqual(-s.half - 0.2);
      expect(b.max.x, o.id).toBeLessThanOrEqual(s.half + 0.2);
      expect(b.min.z, o.id).toBeGreaterThanOrEqual(-s.half - 0.2);
      expect(b.max.z, o.id).toBeLessThanOrEqual(s.half + 0.2);
      const ox = Math.max(0, Math.min(b.max.x, f.x + f.w / 2) - Math.max(b.min.x, f.x - f.w / 2));
      const oz = Math.max(0, Math.min(b.max.z, f.z + f.d / 2) - Math.max(b.min.z, f.z - f.d / 2));
      expect((ox * oz) / (f.w * f.d), `${o.id} mesh covers footprint`).toBeGreaterThan(0.3);
    }
  });

  it('puts spawn, use points and npc spots on free floor', () => {
    const pts: [string, Pt][] = [
      ['spawn', s.spawn],
      ...s.objects.map((o) => [`use:${o.id}`, o.use] as [string, Pt]),
      ...s.npcSpots.map((p, i) => [`npc${i}`, p] as [string, Pt]),
    ];
    if (s.crowd.length) {
      expect(s.npcSpots.length).toBeGreaterThanOrEqual(5);
      expect(s.npcSpots.length).toBeLessThanOrEqual(8);
    }
    expect(s.spawn.z).toBeGreaterThan(0);
    for (const [name, p] of pts) {
      expect(Math.abs(p.x), name).toBeLessThanOrEqual(s.half);
      expect(Math.abs(p.z), name).toBeLessThanOrEqual(s.half);
      for (const o of s.objects) expect(inside(p, o.footprint, shrink), `${name} in ${o.id}`).toBe(false);
    }
  });

  it('can walk from spawn to every use point and npc spot', () => {
    const ok = reachable(s, 0.3);
    for (const o of s.objects) expect(ok(o.use), `use:${o.id}`).toBe(true);
    s.npcSpots.forEach((p, i) => expect(ok(p), `npc${i}`).toBe(true));
  });

  it('stays light enough for phones', () => {
    let meshes = 0;
    let lights = 0;
    const roots = [s.root, ...s.objects.map((o) => o.mesh).filter((m) => !m.parent)];
    for (const r of roots)
      r.traverse((c) => {
        if ((c as { isMesh?: boolean }).isMesh) meshes++;
        if ((c as { isPointLight?: boolean }).isPointLight) lights++;
      });
    expect(meshes).toBeLessThan(400);
    expect(lights).toBeLessThanOrEqual(4);
    expect(() => s.update?.(1.5)).not.toThrow();
  });
});
