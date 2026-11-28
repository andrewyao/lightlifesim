import * as THREE from 'three';

/** Overhead life-sim camera: orbit a ground target, pan, rotate, zoom, with mouse, touch and keys. */
export class SimCamera {
  readonly cam: THREE.PerspectiveCamera;
  target = new THREE.Vector3();
  yaw = Math.PI / 4;
  pitch = 0.9;
  dist = 15;
  bounds = 8;
  private goalYaw = this.yaw;
  private goalDist = this.dist;
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number; sx: number; sy: number; button: number }>();
  private lastTwist = 0;
  private lastPinch = 0;
  private moved = false;
  shake = 0;

  constructor(private el: HTMLElement, private onTap: (x: number, y: number) => void, private onDoubleTap: () => void) {
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.goalDist = THREE.MathUtils.clamp(this.goalDist * (1 + Math.sign(e.deltaY) * 0.12), 6, 48);
    }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('dblclick', () => this.onDoubleTap());
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === 'q') this.goalYaw += Math.PI / 4;
      if (e.key.toLowerCase() === 'e') this.goalYaw -= Math.PI / 4;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  private lastTapAt = 0;

  private down = (e: PointerEvent) => {
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button });
    this.moved = false;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.lastTwist = Math.atan2(b.y - a.y, b.x - a.x);
      this.lastPinch = Math.hypot(b.x - a.x, b.y - a.y);
    }
  };

  private move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8) this.moved = true;
    if (!this.moved) return;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const twist = Math.atan2(b.y - a.y, b.x - a.x);
      const pinch = Math.hypot(b.x - a.x, b.y - a.y);
      this.goalYaw -= twist - this.lastTwist;
      this.goalDist = THREE.MathUtils.clamp(this.goalDist * (this.lastPinch / Math.max(1, pinch)), 6, 48);
      this.lastTwist = twist;
      this.lastPinch = pinch;
    } else if (p.button === 2) {
      this.goalYaw -= dx * 0.008;
    } else {
      this.pan(-dx, -dy, this.dist * 0.0018);
    }
  };

  private up = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (p && !this.moved && this.pointers.size === 0 && p.button === 0) {
      const now = performance.now();
      if (e.pointerType !== 'mouse' && now - this.lastTapAt < 300) this.onDoubleTap();
      this.lastTapAt = now;
      this.onTap(e.clientX, e.clientY);
    }
  };

  private pan(dx: number, dy: number, k: number) {
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.target.addScaledVector(right, dx * k).addScaledVector(fwd, -dy * k);
    this.target.x = THREE.MathUtils.clamp(this.target.x, -this.bounds, this.bounds);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -this.bounds, this.bounds);
  }

  private auto = false;

  /** Slow turntable for menu backdrops. */
  goalOrbit() {
    this.auto = true;
    this.goalDist = 26;
  }

  resetView() {
    this.auto = false;
    this.goalYaw = this.yaw = Math.PI / 4;
    this.goalDist = this.dist = Math.max(16, this.bounds * 2.6 + 3) * (this.cam.aspect < 1 ? 1.45 : 1);
    this.target.set(0, 0, 1);
  }

  focus(p: THREE.Vector3) {
    this.target.set(p.x, 0, p.z);
  }

  resize(w: number, h: number) {
    this.cam.aspect = w / h;
    this.cam.fov = w < h ? 55 : 40;
    this.cam.updateProjectionMatrix();
  }

  update(dt: number, t: number) {
    const k = this.keys;
    const sp = 400 * dt;
    if (k.has('w') || k.has('arrowup')) this.pan(0, -sp, this.dist * 0.0018);
    if (k.has('s') || k.has('arrowdown')) this.pan(0, sp, this.dist * 0.0018);
    if (k.has('a') || k.has('arrowleft')) this.pan(-sp, 0, this.dist * 0.0018);
    if (k.has('d') || k.has('arrowright')) this.pan(sp, 0, this.dist * 0.0018);
    if (this.auto) this.goalYaw += dt * 0.08;
    this.yaw += (this.goalYaw - this.yaw) * Math.min(1, dt * 8);
    this.dist += (this.goalDist - this.dist) * Math.min(1, dt * 8);
    const sway = this.shake;
    const yaw = this.yaw + Math.sin(t * 0.9) * 0.06 * sway;
    const pitch = this.pitch + Math.sin(t * 1.3) * 0.04 * sway;
    const c = this.cam;
    c.position.set(
      this.target.x + Math.sin(yaw) * Math.cos(pitch) * this.dist,
      this.target.y + Math.sin(pitch) * this.dist,
      this.target.z + Math.cos(yaw) * Math.cos(pitch) * this.dist,
    );
    c.up.set(Math.sin(t * 0.7) * 0.08 * sway, 1, 0).normalize();
    c.lookAt(this.target);
  }
}
