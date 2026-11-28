import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { tr } from '../i18n';
import { SimCamera } from './camera';
import { isCachedMaterial } from './kit';
import { createAvatar, type Avatar, type Pose } from './avatar';
import { findPath, isBlocked, makeGrid, steerDir, type Grid } from './pathfinding';
import type { BuiltScene, Lighting, SceneObject } from './scenes/types';
import type { Npc, Person } from '../sim/types';

/** Blur, double vision, color drift and vignette driven by `amount` 0..1. */
const ImpairShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, time: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float amount; uniform float time; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      uv += vec2(sin(uv.y*6.0+time*1.3), cos(uv.x*5.0+time*1.1)) * 0.006 * amount;
      vec2 off = vec2(sin(time*0.8), cos(time*0.6)) * 0.025 * amount;
      vec4 c = vec4(0.0);
      float r = 0.004 * amount;
      for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++) c += texture2D(tDiffuse, uv + vec2(float(i),float(j))*r);
      c /= 25.0;
      vec4 ghost = texture2D(tDiffuse, uv + off);
      c = mix(c, ghost, 0.45*amount);
      c.r = mix(c.r, texture2D(tDiffuse, uv + off*0.5).r, 0.5*amount);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.1, 0.9, 1.15), amount*0.6);
      float v = smoothstep(0.85, 0.2, distance(vUv, vec2(0.5)));
      c.rgb *= mix(1.0, v, amount*0.8);
      gl_FragColor = c;
    }`,
};

interface Actor {
  id: string;
  avatar: Avatar;
  path: [number, number][];
  pose: Pose;
  busyPose: Pose;
  speed: number;
  onArrive?: () => void;
  face?: THREE.Vector3;
  wanderAt: number;
}

export interface Bubble {
  el: HTMLDivElement;
  actorId: string;
  until: number;
}

/** Free GPU buffers of a scene we're leaving. Shared kit materials are cached and reused, so they stay. */
function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt && !isCachedMaterial(mt)) mt.dispose();
  });
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: SimCamera;
  private composer: EffectComposer;
  private impairPass: ShaderPass;
  private bloom?: UnrealBloomPass;
  private lights = new THREE.Group();
  private current?: BuiltScene;
  private grid?: Grid;
  private actors = new Map<string, Actor>();
  private raycaster = new THREE.Raycaster();
  private ring: THREE.Mesh;
  private marker: THREE.Mesh;
  private bubbles: Bubble[] = [];
  impairment = 0;
  private youTag: HTMLDivElement;
  private ripples: { mesh: THREE.Mesh; age: number }[] = [];
  private steering = false;
  private goalMarkers: { el: HTMLDivElement; at: THREE.Vector3 }[] = [];
  private npcBadges = new Map<string, HTMLDivElement>();
  readonly mobile: boolean;
  onPick: (hit: { kind: 'object'; obj: SceneObject; x: number; y: number } | { kind: 'npc'; id: string; x: number; y: number } | { kind: 'ground'; point: THREE.Vector3 } | { kind: 'self'; x: number; y: number }) => void = () => {};

  constructor(private host: HTMLElement, private bubbleLayer: HTMLElement) {
    this.mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    this.camera = new SimCamera(this.renderer.domElement, (x, y) => this.pick(x, y), () => {
      const me = this.actors.get('player');
      if (me) this.camera.focus(me.avatar.root.position);
    });
    this.scene.add(this.lights);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera.cam));
    if (!this.mobile) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.6, 0.85);
      this.composer.addPass(this.bloom);
    }
    this.impairPass = new ShaderPass(ImpairShader);
    this.composer.addPass(this.impairPass);
    this.composer.addPass(new OutputPass());

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 40), new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.03;
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 4), new THREE.MeshStandardMaterial({ color: '#ffd84d', emissive: '#ffb800', emissiveIntensity: 1.2 }));
    this.marker.rotation.x = Math.PI;

    this.youTag = document.createElement('div');
    this.youTag.className = 'you-tag';
    this.youTag.hidden = true;
    bubbleLayer.appendChild(this.youTag);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.resize(w, h);
  }

  load(built: BuiltScene, player: Person, npcs: Npc[]) {
    if (this.current) {
      this.scene.remove(this.current.root);
      this.ring.removeFromParent();
      this.marker.removeFromParent();
      disposeTree(this.current.root);
    }
    for (const b of this.bubbles) b.el.remove();
    this.setGoalMarkers([]);
    for (const b of this.npcBadges.values()) b.remove();
    this.npcBadges.clear();
    this.bubbles = [];
    this.actors.clear();
    this.current = built;
    this.scene.add(built.root);
    for (const o of built.objects) if (!o.mesh.parent) built.root.add(o.mesh);
    this.grid = makeGrid(built.half, built.objects.map((o) => o.footprint));
    this.setLighting(built.lighting);
    this.camera.bounds = built.half;
    this.camera.focus(built.spawn);

    const me = this.addActor(player.id, player, built.spawn);
    this.youTag.textContent = tr('{name} · you', { name: player.name });
    this.youTag.hidden = !player.name;
    this.ripples = [];
    me.root.add(this.ring);
    me.root.add(this.marker);
    built.npcSpots.forEach((spot, i) => {
      const n = npcs[i];
      if (n) this.addActor(n.id, n, spot);
    });
  }

  private addActor(id: string, p: Person, at: THREE.Vector3) {
    const avatar = createAvatar(p.look, p.gender, id === 'player');
    avatar.root.position.copy(at);
    avatar.root.userData.actorId = id;
    avatar.root.rotation.y = Math.random() * Math.PI * 2;
    this.current!.root.add(avatar.root);
    this.actors.set(id, { id, avatar, path: [], pose: 'idle', busyPose: 'busy', speed: id === 'player' ? 3.4 : 1.3, wanderAt: 2 + Math.random() * 6 });
    return avatar;
  }

  restyle(p: Person) {
    this.actors.get(p.id)?.avatar.setLook(p.look, p.gender);
  }

  npcIds(): string[] {
    return [...this.actors.keys()].filter((k) => k !== 'player');
  }

  setLighting(kind: Lighting) {
    this.lights.clear();
    const presets: Record<Lighting, { sky: string; fog: string; hemi: [string, string, number]; sun: [string, number]; amb: number }> = {
      day: { sky: '#9ad8ff', fog: '#c8ecff', hemi: ['#fdfbff', '#7cc576', 1.1], sun: ['#fff3d6', 2.4], amb: 0.25 },
      indoor: { sky: '#2a2f4a', fog: '#2a2f4a', hemi: ['#fff6ea', '#8a7a6a', 1.2], sun: ['#ffe9c7', 1.7], amb: 0.35 },
      evening: { sky: '#f7a072', fog: '#f4b393', hemi: ['#ffd0a8', '#5a4a6a', 0.9], sun: ['#ffb070', 1.6], amb: 0.25 },
      night: { sky: '#121630', fog: '#121630', hemi: ['#6f6cc9', '#2a1f3a', 0.55], sun: ['#ffcf8a', 0.7], amb: 0.2 },
      club: { sky: '#0d0b1f', fog: '#0d0b1f', hemi: ['#7a5cff', '#ff4fa3', 0.6], sun: ['#c9b8ff', 0.5], amb: 0.2 },
    };
    const p = presets[kind];
    this.scene.background = new THREE.Color(p.sky);
    this.scene.fog = new THREE.Fog(p.fog, 28, 60);
    this.lights.add(new THREE.HemisphereLight(p.hemi[0], p.hemi[1], p.hemi[2]));
    this.lights.add(new THREE.AmbientLight('#ffffff', p.amb));
    const sun = new THREE.DirectionalLight(p.sun[0], p.sun[1]);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.mobile ? 1024 : 2048, this.mobile ? 1024 : 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -14;
    c.right = c.top = 14;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.lights.add(sun);
    if (this.bloom) this.bloom.strength = kind === 'club' || kind === 'night' ? 0.7 : 0.25;
  }

  private ndc(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  private pick(x: number, y: number) {
    if (!this.current) return;
    this.raycaster.setFromCamera(this.ndc(x, y), this.camera.cam);
    const hits = this.raycaster.intersectObject(this.current.root, true);
    for (const h of hits) {
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) {
        if (o.userData.actorId) {
          const id = o.userData.actorId as string;
          return this.onPick(id === 'player' ? { kind: 'self', x, y } : { kind: 'npc', id, x, y });
        }
        if (o.userData.objectId) {
          const obj = this.current.objects.find((ob) => ob.id === o!.userData.objectId);
          if (obj) return this.onPick({ kind: 'object', obj, x, y });
        }
      }
    }
    const ground = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ground)) {
      const half = this.current.half - 0.4;
      ground.x = THREE.MathUtils.clamp(ground.x, -half, half);
      ground.z = THREE.MathUtils.clamp(ground.z, -half, half);
      this.ripple(ground);
      this.onPick({ kind: 'ground', point: ground });
    }
  }

  /** Small badge over each NPC's head: who is already your friend, and who isn't yet. */
  setNpcBadges(items: { id: string; icon: string; friend: boolean; title: string }[]) {
    for (const it of items) {
      let el = this.npcBadges.get(it.id);
      if (!el) {
        el = document.createElement('div');
        this.bubbleLayer.appendChild(el);
        this.npcBadges.set(it.id, el);
      }
      el.className = `npc-badge ${it.friend ? 'friend' : 'stranger'}`;
      el.textContent = it.icon;
      el.title = it.title;
    }
  }

  /** Floating ⭐ tags over objects that advance one of today's goals. */
  onMarker: (goalId: string, objectId: string) => void = () => {};

  distanceTo(id: string, p: THREE.Vector3): number | undefined {
    return this.actors.get(id)?.avatar.root.position.distanceTo(p);
  }

  setGoalMarkers(items: { objectId: string; icon: string; goalId: string }[]) {
    for (const m of this.goalMarkers) m.el.remove();
    this.goalMarkers = [];
    if (!this.current) return;
    for (const it of items) {
      const obj = this.current.objects.find((o) => o.id === it.objectId);
      if (!obj) continue;
      const box = new THREE.Box3().setFromObject(obj.mesh);
      const at = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.5, (box.min.z + box.max.z) / 2);
      const el = document.createElement('div');
      el.className = 'goal-marker';
      el.textContent = `⭐ ${it.icon}`;
      el.title = tr('Tap to do this goal');
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', () => this.onMarker(it.goalId, it.objectId));
      this.bubbleLayer.appendChild(el);
      this.goalMarkers.push({ el, at });
    }
  }

  /** Expanding ring where the player tapped, so a tap visibly means "go here". */
  ripple(at: THREE.Vector3) {
    if (!this.current) return;
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.04, at.z);
    this.current.root.add(mesh);
    this.ripples.push({ mesh, age: 0 });
  }

  /** Direct WASD/arrow movement relative to the camera. Returns false if nothing moved. */
  steer(fwd: number, right: number, dt: number): boolean {
    const a = this.actors.get('player');
    if (!a || !this.grid || (!fwd && !right)) {
      if (this.steering && a) a.pose = 'idle';
      this.steering = false;
      return false;
    }
    a.path = [];
    a.onArrive = undefined;
    const [dx, dz] = steerDir(this.camera.yaw, fwd, right);
    const r = a.avatar.root;
    const step = a.speed * 1.15 * dt * (1 - this.impairment * 0.4);
    const nx = r.position.x + dx * step;
    const nz = r.position.z + dz * step;
    if (!isBlocked(this.grid, nx, nz)) r.position.set(nx, 0, nz);
    else if (!isBlocked(this.grid, nx, r.position.z)) r.position.x = nx;
    else if (!isBlocked(this.grid, r.position.x, nz)) r.position.z = nz;
    r.rotation.y = Math.atan2(dx, dz);
    a.pose = 'walk';
    this.steering = true;
    this.camera.follow = r.position;
    return true;
  }

  walk(id: string, to: THREE.Vector3, face?: THREE.Vector3, onArrive?: () => void) {
    const a = this.actors.get(id);
    if (!a || !this.grid) return;
    const p = a.avatar.root.position;
    a.path = findPath(this.grid, [p.x, p.z], [to.x, to.z]);
    a.face = face;
    a.onArrive = onArrive;
    a.pose = 'walk';
    if (!a.path.length) {
      a.pose = 'idle';
      a.onArrive = undefined;
      if (face) this.faceTo(id, face);
      onArrive?.();
      return;
    }
    if (id === 'player') this.camera.follow = a.avatar.root.position;
  }

  /** Walk an NPC to stand next to another actor (for conversations). */
  approach(id: string, targetId: string, onArrive?: () => void) {
    const t = this.actors.get(targetId);
    const a = this.actors.get(id);
    if (!t || !a) return;
    const tp = t.avatar.root.position;
    const ap = a.avatar.root.position;
    const dir = new THREE.Vector3().subVectors(ap, tp).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
    dir.normalize().multiplyScalar(0.9);
    this.walk(id, tp.clone().add(dir), tp.clone(), () => {
      this.faceTo(targetId, a.avatar.root.position);
      onArrive?.();
    });
  }

  faceTo(id: string, p: THREE.Vector3) {
    const a = this.actors.get(id);
    if (!a) return;
    const r = a.avatar.root;
    r.rotation.y = Math.atan2(p.x - r.position.x, p.z - r.position.z);
  }

  setPose(id: string, pose: Pose) {
    const a = this.actors.get(id);
    if (a) a.pose = pose;
  }

  stop(id: string) {
    const a = this.actors.get(id);
    if (a) {
      a.path = [];
      a.onArrive = undefined;
      a.pose = 'idle';
    }
  }

  bubble(actorId: string, text: string, ms = 2600, cls = '') {
    for (const b of this.bubbles.filter((b) => b.actorId === actorId)) b.until = 0;
    const el = document.createElement('div');
    el.className = `bubble ${cls}`;
    el.textContent = text;
    this.bubbleLayer.appendChild(el);
    this.bubbles.push({ el, actorId, until: performance.now() + ms });
  }

  screenOf(id: string): { x: number; y: number } | null {
    const a = this.actors.get(id);
    if (!a) return null;
    const v = a.avatar.head().project(this.camera.cam);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  frame(dt: number, t: number, timeScale: number) {
    for (const a of this.actors.values()) {
      const r = a.avatar.root;
      if (a.path.length) {
        const [tx, tz] = a.path[0];
        const dx = tx - r.position.x;
        const dz = tz - r.position.z;
        const d = Math.hypot(dx, dz);
        const step = a.speed * dt * Math.max(1, timeScale * 0.7) * (a.id === 'player' ? 1 - this.impairment * 0.4 : 1);
        if (d <= step) {
          r.position.x = tx;
          r.position.z = tz;
          a.path.shift();
          if (!a.path.length) {
            a.pose = 'idle';
            if (a.face) this.faceTo(a.id, a.face);
            const cb = a.onArrive;
            a.onArrive = undefined;
            cb?.();
          }
        } else {
          const wob = a.id === 'player' ? Math.sin(t * 3) * this.impairment * 0.6 : 0;
          const ang = Math.atan2(dx, dz) + wob;
          r.position.x += Math.sin(ang) * step;
          r.position.z += Math.cos(ang) * step;
          const cur = r.rotation.y;
          let diff = Math.atan2(dx, dz) - cur;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          r.rotation.y = cur + diff * Math.min(1, dt * 12);
        }
      } else if (a.id !== 'player' && timeScale > 0 && a.pose === 'idle') {
        a.wanderAt -= dt * timeScale;
        if (a.wanderAt <= 0 && this.current) {
          a.wanderAt = 4 + Math.random() * 8;
          const spot = this.current.npcSpots[Math.floor(Math.random() * this.current.npcSpots.length)];
          const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6);
          this.walk(a.id, spot.clone().add(jitter));
        }
      }
      a.avatar.update(dt, t, a.pose);
    }
    this.marker.position.y = 2.75 + Math.sin(t * 3) * 0.12;
    for (const rp of this.ripples) {
      rp.age += dt;
      rp.mesh.scale.setScalar(1 + rp.age * 3);
      (rp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - rp.age / 0.7);
      if (rp.age > 0.7) {
        rp.mesh.removeFromParent();
        rp.mesh.geometry.dispose();
        (rp.mesh.material as THREE.Material).dispose();
      }
    }
    this.ripples = this.ripples.filter((rp) => rp.age <= 0.7);
    const rect = this.renderer.domElement.getBoundingClientRect();
    for (const m of this.goalMarkers) {
      const v = m.at.clone().project(this.camera.cam);
      const bob = Math.sin(t * 3) * 4;
      m.el.style.transform = `translate(${rect.left + ((v.x + 1) / 2) * rect.width}px, ${rect.top + ((1 - v.y) / 2) * rect.height + bob}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of this.npcBadges) {
      const p = this.screenOf(id);
      if (p) el.style.transform = `translate(${p.x}px, ${p.y - 6}px) translate(-50%, -100%)`;
    }
    const sp = this.screenOf('player');
    if (sp && !this.youTag.hidden) this.youTag.style.transform = `translate(${sp.x}px, ${sp.y - 34}px) translate(-50%, -100%)`;
    this.marker.rotation.y = t * 1.5;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 4) * 0.25;
    this.current?.update?.(t);

    const now = performance.now();
    this.bubbles = this.bubbles.filter((b) => {
      if (now > b.until) {
        b.el.remove();
        return false;
      }
      const sp = this.screenOf(b.actorId);
      if (sp) b.el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
      return true;
    });

    this.camera.shake = this.impairment;
    this.camera.update(dt, t);
    this.impairPass.uniforms.amount.value = this.impairment;
    this.impairPass.uniforms.time.value = t;
    this.impairPass.enabled = this.impairment > 0.01;
    this.composer.render(dt);
  }

  playerPos(): THREE.Vector3 {
    return this.actors.get('player')?.avatar.root.position ?? new THREE.Vector3();
  }
}
