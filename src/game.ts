import { tr } from './i18n';
import * as THREE from 'three';
import { ACTIONS, canDo, type ActionDef } from './sim/actions';
import { afterAction, applyOutcome, byId, rollRandom, type ActiveEvent } from './sim/events/engine';
import type { Choice } from './sim/events/types';
import { endDay, SCENE_MINUTES, SLOT_START, startDayReport, unlock } from './sim/life';
import { rng } from './sim/rng';
import { load, save } from './sim/save';
import { mentorTip, socialOptions, doSocial, SOCIAL } from './sim/social';
import { optionsFor } from './sim/planner';
import { newGame, npcById } from './sim/state';
import { applyActionSlice, payForAction, tickNeeds } from './sim/tick';
import { clamp } from './sim/attributes';
import { attrLabel, sceneLabel, slotLabel, vibeLabel } from './i18n/labels';
import { checkLifeGoals, goalsOnAction, goalsOnLeave, goalsOnSocial } from './sim/goals';
import { ATTRS, NEEDS, type Attr, type DailyGoal, type GameState, type Need, type Npc, type SceneId } from './sim/types';
import { $, toast } from './ui/dom';
import { clearOverlay, showEvent, showOutcome, showOutcomeNote } from './ui/eventCard';
import { createHud, type Hud } from './ui/hud';
import { closeRadial, openRadial, type RadialOption } from './ui/radial';
import { runTour } from './ui/tour';
import { creatorScreen, endScreen, plannerScreen, summaryScreen, titleScreen } from './ui/screens';
import { SCENES } from './world/scenes';
import type { BuiltScene, SceneObject } from './world/scenes/types';
import { Stage } from './world/stage';

/** Game minutes per real second at 1× speed. */
const MIN_PER_SEC = 5;

type Job =
  | { kind: 'object'; obj: SceneObject; action: ActionDef }
  | { kind: 'social'; npc: Npc; social: string }
  | { kind: 'walk'; point: THREE.Vector3 };

interface Running {
  job: Job;
  phase: 'walking' | 'doing';
  done: number;
  before?: Record<Attr, number>;
}

export class Game {
  private s!: GameState;
  private stage: Stage;
  private hud?: Hud;
  private scene?: BuiltScene;
  private present: Npc[] = [];
  private speed = 1;
  private queue: Job[] = [];
  private running: Running | null = null;
  private event: ActiveEvent | null = null;
  private idleMinutes = 0;
  private mode: 'menu' | 'scene' | 'modal' = 'menu';
  private last = performance.now();
  private t = 0;
  private keys = new Set<string>();
  private touring = false;
  private lastEventAt = -999;

  constructor() {
    this.stage = new Stage($('#viewport'), $('#bubbles'));
    this.stage.onPick = (hit) => this.onPick(hit);
    this.stage.onMarker = (goalId, objectId) => this.doGoal(goalId, objectId);
    // a calm backdrop behind menus
    this.stage.load(SCENES.park({ ownedItems: [], age: 14 }), demoPerson(), []);
    this.stage.camera.goalOrbit();
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('keydown', (e) => {
      if (this.mode !== 'scene') return;
      const k = e.key.toLowerCase();
      if (MOVE_KEYS.has(k)) {
        e.preventDefault();
        if (!this.keys.size) this.dropWalking();
        this.keys.add(k);
        closeRadial();
      }
      if (e.key === ' ') this.setSpeed(this.speed ? 0 : 1);
      if (e.key === '1' || e.key === '2' || e.key === '3') this.setSpeed(Number(e.key));
    });
    requestAnimationFrame(this.loop);
    // Save when the page is closed, hidden or reloaded by an update, so a scene resumes where it was.
    addEventListener('pagehide', () => this.saveOnExit());
    document.addEventListener('visibilitychange', () => document.hidden && this.saveOnExit());
    this.title();
  }

  private title() {
    this.mode = 'menu';
    this.hud?.hide();
    const saved = load();
    titleScreen(!!saved, () => this.create(), () => {
      if (saved) this.begin(saved);
    });
  }

  private create() {
    creatorScreen((p) => this.begin(newGame(p)));
  }

  private begin(s: GameState) {
    this.s = s;
    // Continue can resume straight into a scene, which doesn't draw its own overlay; clear the title screen.
    clearOverlay();
    this.hud = createHud({
      leave: () => this.leaveScene(),
      cancel: (i) => this.cancel(i),
      goal: (id) => this.doGoal(id),
      togglePause: () => this.setSpeed(this.speed ? 0 : 1),
    });
    this.hud.hide();
    this.relabelPlan();
    if (s.plan.length && s.pickIndex < s.plan.length) this.enterScene(s.midScene);
    else this.plan();
  }

  private saveOnExit() {
    if (!this.s || this.mode === 'menu' || !this.s.alive) return;
    this.dropRunning();
    this.queue = [];
    save(this.s);
  }

  /** First-day tour over the live HUD; the game pauses while it's open. */
  private tour(force: boolean) {
    if (this.mode !== 'scene') return;
    const was = this.speed;
    runTour(this.stage.mobile, {
      force,
      onStart: () => {
        this.touring = true;
        this.setSpeed(0);
      },
      onEnd: () => {
        this.touring = false;
        this.setSpeed(was || 1);
      },
    });
  }


  /** Plan labels are saved already translated; rebuild them so a language switch applies to today's plan too. */
  private relabelPlan() {
    for (const p of this.s.plan) {
      const o = optionsFor(this.s, p.slot).find((x) => x.scene === p.scene && x.withNpc === p.withNpc);
      if (o) p.label = o.label;
    }
  }

  private plan() {
    this.mode = 'modal';
    this.hud?.hide();
    startDayReport(this.s);
    plannerScreen(this.s, () => {
      clearOverlay();
      this.enterScene();
    }, {
      save: () => save(this.s),
      quit: () => {
        save(this.s);
        toast(tr('Game saved'), 'good');
        this.title();
      },
    });
  }

  private enterScene(resume = false) {
    const s = this.s;
    const pick = s.plan[s.pickIndex];
    if (!resume) {
      s.clock = SLOT_START[pick.slot];
      s.sceneMinutesLeft = SCENE_MINUTES;
      s.sceneEventsFired = [];
      s.peakImpairment = s.impairment;
    }
    s.midScene = true;
    this.lastEventAt = s.clock - 30;
    this.queue = [];
    this.dropRunning();
    this.idleMinutes = 0;
    const built = SCENES[pick.scene]({ ownedItems: s.ownedItems, age: s.player.age });
    this.scene = built;
    this.present = this.castFor(pick.scene, built, pick.withNpc);
    this.stage.load(built, s.player, this.present);
    this.stage.camera.resetView();
    this.stage.camera.focus(built.spawn.clone().multiplyScalar(0.75));
    this.refreshGoalMarkers();
    this.refreshBadges();
    this.mode = 'scene';
    this.hud!.show();
    if (pick.withNpc) {
      const n = npcById(s, pick.withNpc);
      if (n) setTimeout(() => this.stage.bubble(n.id, tr('Hey {name}! 👋', { name: s.player.name })), 600);
    }
    if (s.queuedEvents.length) setTimeout(() => this.fireQueued(), 900);
    else setTimeout(() => this.tour(false), 700);
    if (s.flags.includes('hungover') && s.pickIndex === 0) toast(tr("🤕 Hungover: everything is harder today"), 'bad');
  }

  /** Who is at this scene: the friend you came with, then people whose vibe fits the place. */
  private castFor(scene: SceneId, built: BuiltScene, withNpc?: string): Npc[] {
    const s = this.s;
    const slots = Math.min(built.npcSpots.length, scene === 'party' || scene === 'school' ? 6 : 4);
    const out: Npc[] = [];
    const w = npcById(s, withNpc);
    if (w) out.push(w);
    const pool = s.npcs.filter((n) => n !== w && (built.crowd.includes(n.vibe) || n.dating));
    while (out.length < slots && pool.length) {
      const i = Math.floor(rng(s) * pool.length);
      const [n] = pool.splice(i, 1);
      if (n.vibe === 'mentor' && scene !== 'school' && scene !== 'park' && scene !== 'gym' && scene !== 'church') continue;
      if (rng(s) < 0.75 || n.dating || n.friendship > 40) out.push(n);
    }
    return out;
  }

  private setSpeed(n: number) {
    this.speed = n;
  }

  private onPick(hit: Parameters<Stage['onPick']>[0]) {
    if (this.mode !== 'scene' || !this.scene) return;
    const s = this.s;
    if (hit.kind === 'ground') {
      closeRadial();
      this.enqueue({ kind: 'walk', point: hit.point }, true);
      return;
    }
    if (hit.kind === 'self') {
      openRadial(hit.x, hit.y, s.player.name, [
        { icon: '🧭', label: tr("Think it over"), run: () => toast(mentorTip(s).replace(/[“”「」]/g, ''), 'neutral', 5200) },
        { icon: '💧', label: tr("Drink water"), run: () => this.enqueueAction(ACTIONS.water) },
        ...(s.impairment > 20 ? [{ icon: '🚕', label: tr("Call a ride home"), run: () => this.callRide() }] : []),
      ]);
      return;
    }
    if (hit.kind === 'object') {
      const o = hit.obj;
      const goalActions = new Set(s.dailyGoals.filter((g) => !g.done).flatMap((g) => g.actions));
      const ordered = [...o.actions].sort((x, y) => Number(goalActions.has(y)) - Number(goalActions.has(x)));
      const opts: RadialOption[] = ordered.map((id) => ACTIONS[id]).filter(Boolean).map((a) => ({
        icon: a.icon,
        label: a.label,
        badge: goalActions.has(a.id) ? tr('⭐ Goal') : a.gate ? Object.entries(a.gate).map(([k, v]) => `${attrLabel(k as Attr)} ${v}`).join(' ') : undefined,
        disabled: canDo(s, a) ? undefined : whyNot(s, a),
        run: () => (a.id === 'callRide' ? this.callRide() : this.enqueue({ kind: 'object', obj: o, action: a })),
      }));
      openRadial(hit.x, hit.y, o.label, opts);
      return;
    }
    const npc = npcById(s, hit.id);
    const wantsChat = s.dailyGoals.some((g) => !g.done && g.kind === 'social');
    if (!npc) return;
    const opts = socialOptions(s, npc).map((a) => ({ icon: a.icon, label: a.label, badge: wantsChat && ['talk', 'joke', 'compliment', 'deepTalk'].includes(a.id) ? tr('⭐ Goal') : a.gateEq ? `EQ ${a.gateEq}` : undefined, run: () => this.enqueue({ kind: 'social', npc, social: a.id }) }));
    const locked = SOCIAL.filter((a) => a.gateEq && s.player.attrs.eq < a.gateEq).map((a) => ({ icon: a.icon, label: a.label, disabled: tr('Needs EQ {n}', { n: a.gateEq! }), run: () => {} }));
    openRadial(hit.x, hit.y, `${npc.name} · ${vibeLabel(npc.vibe)}`, [...opts, ...locked]);
  }

  private callRide() {
    const s = this.s;
    if (s.money < 15) {
      toast(tr("Not enough money for a ride. Call family instead."), 'bad');
      s.needs.social = Math.max(0, s.needs.social - 5);
    } else s.money -= 15;
    unlock(s, 'drunkDriving');
    toast(tr("🚕 You got home safe. Smart call."), 'good');
    this.leaveScene();
  }

  private enqueue(job: Job, replace = false) {
    if (replace) {
      this.queue = [];
      if (this.running) {
        this.stage.stop('player');
        this.dropRunning();
      }
    }
    if (this.queue.length >= 5) return toast(tr("Queue is full"), 'neutral', 1200);
    this.queue.push(job);
    this.idleMinutes = 0;
  }

  private enqueueAction(a: ActionDef) {
    const o = this.scene?.objects.find((x) => x.actions.includes(a.id));
    if (o) this.enqueue({ kind: 'object', obj: o, action: a });
    else this.enqueue({ kind: 'object', obj: { id: 'self', label: tr("Self"), actions: [], mesh: new THREE.Group(), footprint: { x: 0, z: 0, w: 0, d: 0 }, use: this.stage.playerPos().clone(), face: this.stage.playerPos().clone().add(new THREE.Vector3(0, 0, 1)) }, action: a });
  }

  /** Abandon the current action, refunding the unused share of anything it cost. */
  private dropRunning() {
    const r = this.running;
    this.running = null;
    if (r?.phase === 'doing' && r.job.kind === 'object' && (r.job.action.money ?? 0) < 0) {
      const unused = 1 - r.done / r.job.action.minutes;
      this.s.money += -r.job.action.money! * unused;
    }
  }

  /** Keyboard movement takes over from any walk in progress; queued actions wait. */
  private dropWalking() {
    if (this.running?.phase === 'walking') {
      this.running = null;
      if (this.queue[0]?.kind === 'walk') this.queue.shift();
    }
    this.idleMinutes = 0;
  }

  private cancel(i: number) {
    if (i === 0 && this.running) {
      this.stage.stop('player');
      this.dropRunning();
      this.queue.shift();
    } else this.queue.splice(i, 1);
  }

  private startNext() {
    const job = this.queue[0];
    if (!job) return;
    this.running = { job, phase: 'walking', done: 0 };
    const arrive = () => {
      if (this.running?.job !== job) return;
      if (job.kind === 'walk') return this.finish();
      if (job.kind === 'object' && !payForAction(this.s, job.action)) {
        toast(tr("Not enough money"), 'bad');
        return this.finish(true);
      }
      this.running.phase = 'doing';
      this.running.before = { ...this.s.player.attrs };
      const pose = job.kind === 'object' && ['dance'].includes(job.action.id) ? 'dance' : job.kind === 'object' && ['nap', 'sitBench', 'watchTv', 'videoGames', 'mingle'].includes(job.action.id) ? 'idle' : job.kind === 'social' ? 'idle' : 'busy';
      this.stage.setPose('player', pose);
      if (job.kind === 'social') {
        this.stage.faceTo(job.npc.id, this.stage.playerPos());
        const opt = SOCIAL.find((x) => x.id === job.social)!;
        this.stage.bubble('player', opt.icon, 1400);
      }
    };
    if (job.kind === 'walk') this.stage.walk('player', job.point, undefined, arrive);
    else if (job.kind === 'object') this.stage.walk('player', job.obj.use, job.obj.face, arrive);
    else this.stage.approach('player', job.npc.id, arrive);
  }

  private finish(aborted = false) {
    const r = this.running;
    this.running = null;
    this.queue.shift();
    this.stage.setPose('player', 'idle');
    if (!r || aborted) return;
    const s = this.s;
    if (r.job.kind === 'object') {
      const a = r.job.action;
      if (r.before) this.showGains(r.before);
      this.celebrate(goalsOnAction(s, a.id));
      // GPA drifts toward what your intelligence earns (Int 40 ≈ 2.5, Int 80 ≈ 3.5).
      if (a.id === 'takeTest' || a.id === 'attendClass') s.gpa = clamp(s.gpa + (1.5 + s.player.attrs.intelligence / 40 - s.gpa) * 0.04, 0, 4);
      const ev = a.triggers ? afterAction(s, this.scene!.id, a.id, this.present) : null;
      if (ev) this.openEvent(ev);
    } else if (r.job.kind === 'social') {
      const res = doSocial(s, r.job.npc, r.job.social);
      this.stage.bubble(r.job.npc.id, res.good ? '😊' : '😕', 1600);
      toast(res.text, res.good ? 'good' : 'bad', 2600);
      this.celebrate(goalsOnSocial(s, res.good));
      this.refreshBadges();
      if (res.lesson && s.report.lessons.includes(res.lesson)) toast(tr("📓 Lesson unlocked"), 'lesson', 2000);
    }
  }

  private fireQueued() {
    if (this.event || this.mode !== 'scene') return;
    const id = this.s.queuedEvents.shift();
    if (!id) return;
    const ev = byId(this.s, id, this.present);
    if (ev) this.openEvent(ev);
  }

  private openEvent(ev: ActiveEvent) {
    this.event = ev;
    this.lastEventAt = this.s.clock;
    closeRadial();
    if (ev.ctx.actor && this.present.includes(ev.ctx.actor)) this.stage.approach(ev.ctx.actor.id, 'player');
    if (!ev.choices.length) {
      this.event = null;
      return;
    }
    showEvent(ev, this.s.impairment, (c) => this.resolve(ev, c));
  }

  private resolve(ev: ActiveEvent, c: Choice) {
    const o = c.resolve(ev.ctx);
    const ap = applyOutcome(this.s, ev, o);
    this.stage.restyle(this.s.player);
    this.refreshBadges();
    // Death keeps a full card so it can't be missed; everything else closes the event right away.
    if (!this.s.alive) {
      return showOutcome(ap, () => {
        clearOverlay();
        this.event = null;
        this.gameOver();
      });
    }
    clearOverlay();
    this.event = null;
    showOutcomeNote(ap);
    if (o.leave) return this.leaveScene();
    if (this.s.queuedEvents.length) this.fireQueued();
  }

  private leaveScene() {
    if (this.mode !== 'scene' || this.event) return;
    closeRadial();
    const s = this.s;
    this.dropRunning();
    if (this.scene) this.celebrate(goalsOnLeave(s, this.scene.id));
    s.pickIndex += 1;
    s.midScene = false;
    save(s);
    if (s.pickIndex < s.plan.length) return this.enterScene();
    this.mode = 'modal';
    this.hud!.hide();
    const alive = endDay(s);
    save(s);
    if (!alive) return this.gameOver();
    summaryScreen(s, () => this.plan());
  }

  /** "+1.6 🧠  +0.5 ✨" over the player when an action finishes. */
  private showGains(before: Record<Attr, number>) {
    const icons: Record<Attr, string> = { physical: '💪', appearance: '✨', intelligence: '🧠', eq: '💛' };
    const parts = ATTRS.map((k) => [k, this.s.player.attrs[k] - before[k]] as const)
      .filter(([, d]) => Math.abs(d) >= 0.05)
      .map(([k, d]) => `${d > 0 ? '+' : ''}${d.toFixed(1)} ${icons[k]}`);
    if (parts.length) this.stage.bubble('player', parts.join('  '), 2200, parts.some((p) => p.startsWith('-')) && !parts.some((p) => p.startsWith('+')) ? 'gain neg' : 'gain');
  }

  private celebrate(goals: DailyGoal[]) {
    for (const g of goals) {
      const reward = Object.entries(g.reward).map(([k, v]) => `+${v} ${({ physical: '💪', appearance: '✨', intelligence: '🧠', eq: '💛' } as Record<string, string>)[k]}`).join(' ');
      toast(tr("✅ Goal complete: {text}  {reward} ⭐", { text: tr(g.text), reward: reward }), 'good', 3400);
    }
    for (const lg of checkLifeGoals(this.s)) toast(tr("🏆 Life goal achieved: {text}!", { text: lg.text }), 'lesson', 4200);
    if (goals.length) this.refreshGoalMarkers();
  }

  /** Tapping a goal (in the tracker or on a ⭐ marker) starts the action that completes it. */
  private doGoal(id: string, objectId?: string) {
    if (this.mode !== 'scene' || !this.scene) return;
    const s = this.s;
    const g = s.dailyGoals.find((x) => x.id === id);
    if (!g || g.done) return;
    if (g.kind === 'social') {
      const me = this.stage.playerPos();
      const near = this.present.filter((n) => n.vibe !== 'mentor' || this.present.length === 1).sort((a, b) => (this.stage.distanceTo(a.id, me) ?? 99) - (this.stage.distanceTo(b.id, me) ?? 99))[0];
      if (!near) return toast(tr("Nobody to chat with here. Try a busier place."), 'neutral');
      return this.enqueue({ kind: 'social', npc: near, social: 'talk' });
    }
    if (g.kind === 'sober') return toast(tr("🧠 Just enjoy the party without letting your Impairment climb past 30. It completes when you leave."), 'neutral', 4200);
    const o = objectId ? this.scene.objects.find((x) => x.id === objectId) : this.bestObjectFor(g);
    const a = o && g.actions.map((x) => ACTIONS[x]).find((x) => x && o.actions.includes(x.id));
    if (o && a) {
      if (!canDo(s, a)) return toast(`${a.label}: ${whyNot(s, a)}`, 'bad');
      closeRadial();
      return this.enqueue({ kind: 'object', obj: o, action: a });
    }
    const where = g.scene ? sceneLabel(g.scene) : tr('another place');
    toast(tr("You can do “{text}” at {where} later today.", { text: tr(g.text), where: where }), 'neutral', 3200);
  }

  private refreshBadges() {
    this.stage.setNpcBadges(this.present.map((n) => {
      const friend = n.friendship >= 30;
      return { id: n.id, friend: friend || n.dating, icon: n.dating ? '💕' : friend ? '💛' : '❓', title: n.dating ? tr('Dating') : friend ? tr('Friend') : tr('Not a friend yet') };
    }));
  }

  private refreshGoalMarkers() {
    if (!this.scene) return;
    const open = this.s.dailyGoals.filter((g) => !g.done && g.kind === 'action');
    const marks: { objectId: string; icon: string; goalId: string }[] = [];
    for (const g of open) {
      const o = this.bestObjectFor(g);
      if (o && !marks.some((m) => m.objectId === o.id)) marks.push({ objectId: o.id, icon: g.icon, goalId: g.id });
    }
    this.stage.setGoalMarkers(marks);
  }

  /** The object a goal points at: one whose main action is the goal's, else the nearest that offers it. */
  private bestObjectFor(g: DailyGoal): SceneObject | undefined {
    const offers = this.scene?.objects.filter((o) => g.actions.some((a) => o.actions.includes(a))) ?? [];
    const main = offers.find((o) => g.actions.includes(o.actions[0]) && offers.filter((x) => x.actions[0] === o.actions[0]).length === 1);
    if (main) return main;
    const me = this.stage.playerPos();
    return offers.sort((a, b) => a.use.distanceTo(me) - b.use.distanceTo(me))[0];
  }

  private gameOver() {
    this.mode = 'modal';
    this.hud?.hide();
    save(this.s);
    endScreen(this.s, () => this.create());
  }


  /** Free will: when idle, satisfy the lowest need with the best object in the scene. */
  private autonomy() {
    const s = this.s;
    if (!s.freeWill || !this.scene || this.queue.length) return;
    const low = NEEDS.reduce<Need>((a, k) => (s.needs[k] < s.needs[a] ? k : a), 'energy');
    if (s.needs[low] > 30) return;
    let best: { o: SceneObject; a: ActionDef; v: number } | null = null;
    for (const o of this.scene.objects)
      for (const id of o.actions) {
        const a = ACTIONS[id];
        if (!a || !canDo(s, a) || a.impairment || a.money) continue;
        const v = (a.needs?.[low] ?? 0) / a.minutes;
        if (v > 0 && (!best || v > best.v)) best = { o, a, v };
      }
    if (best) {
      this.enqueue({ kind: 'object', obj: best.o, action: best.a });
      this.stage.bubble('player', `${best.a.icon}?`, 1200, 'think');
    } else if (low === 'social' && this.present.length) {
      this.enqueue({ kind: 'social', npc: this.present[Math.floor(rng(s) * this.present.length)], social: 'talk' });
    }
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    const active = this.mode === 'scene' && !this.event;
    const scale = active ? this.speed : 0;
    if (active) {
      const k = this.keys;
      const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
      const right = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
      if (this.stage.steer(fwd, right, dt)) this.idleMinutes = 0;
    }
    if (active && this.speed > 0 && !this.keys.size) this.simulate(dt * MIN_PER_SEC * this.speed);
    else if (active && this.speed > 0) this.simulate(dt * MIN_PER_SEC * this.speed, true);
    this.stage.impairment += ((this.s?.impairment ?? 0) / 100 - this.stage.impairment) * Math.min(1, dt * 2);
    this.stage.frame(dt, this.t, this.mode === 'menu' ? 1 : scale);
    if (this.mode === 'scene' && this.hud) this.hud.update(this.s, this.hudInfo());
    requestAnimationFrame(this.loop);
  };

  private simulate(realMinutes: number, steering = false) {
    const s = this.s;
    // Walking is free: the scene clock only runs while you're doing something or standing around.
    const walking = steering || this.running?.phase === 'walking';
    const minutes = walking ? 0 : realMinutes;
    tickNeeds(s, minutes);
    s.sceneMinutesLeft -= minutes;
    if (!steering && !this.running && this.queue.length) this.startNext();
    const r = this.running;
    if (r && r.phase === 'doing') {
      if (r.job.kind === 'object') {
        const a = r.job.action;
        const step = Math.min(minutes, a.minutes - r.done);
        applyActionSlice(s, a, step / a.minutes);
        r.done += step;
        if (r.done >= a.minutes) this.finish();
      } else if (r.job.kind === 'social') {
        const total = SOCIAL.find((x) => x.id === (r.job as { social: string }).social)?.minutes ?? 10;
        r.done += minutes;
        if (r.done >= total) this.finish();
      }
    }
    if (!steering && !this.running && !this.queue.length) {
      this.idleMinutes += minutes;
      if (this.idleMinutes > 12) {
        this.idleMinutes = 0;
        this.autonomy();
      }
    }
    if (!this.event && this.scene && s.clock - this.lastEventAt > 45) {
      const ev = rollRandom(s, this.scene.id, this.present, minutes);
      if (ev) this.openEvent(ev);
    }
    const finishing = this.running?.phase === 'doing' && s.sceneMinutesLeft > -120;
    if (s.sceneMinutesLeft <= 0 && !this.event && !finishing) {
      toast(tr("⏰ Time to move on"), 'neutral', 1500);
      this.leaveScene();
    }
  }

  private hudInfo() {
    const s = this.s;
    const pick = s.plan[s.pickIndex];
    const queue = this.queue.map((j, i) => {
      const progress = i === 0 && this.running?.phase === 'doing' ? this.running.done / (j.kind === 'object' ? j.action.minutes : SOCIAL.find((x) => j.kind === 'social' && x.id === j.social)?.minutes ?? 10) : 0;
      if (j.kind === 'object') return { icon: j.action.icon, label: j.action.label, progress };
      if (j.kind === 'social') return { icon: SOCIAL.find((x) => x.id === j.social)?.icon ?? '💬', label: tr("{social} with {name}", { social: SOCIAL.find((x) => x.id === j.social)?.label ?? j.social, name: j.npc.name }), progress };
      return { icon: '👣', label: tr("Walk"), progress };
    });
    return { scene: this.scene?.title ?? '', sceneId: this.scene?.id, slot: pick ? slotLabel(pick.slot) : '', paused: this.speed === 0 && !this.touring, speed: this.speed, minutesLeft: Math.max(0, s.sceneMinutesLeft), minutesTotal: SCENE_MINUTES, part: s.pickIndex + 1, parts: s.plan.length, queue };
  }
}


const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

function whyNot(s: GameState, a: ActionDef): string {
  if (a.minAge !== undefined && s.player.age < a.minAge) return tr("Age {minAge}+", { minAge: a.minAge });
  if (a.money && s.money < -a.money) return tr("Not enough money");
  if (a.gate) return tr("Needs {join}", { join: Object.entries(a.gate).map(([k, v]) => `${attrLabel(k as Attr)} ${v}`).join(', ') });
  return tr("Unavailable");
}

function demoPerson() {
  return { id: 'player', name: '', gender: 'female' as const, age: 14, attrs: { physical: 0, appearance: 0, intelligence: 0, eq: 0 }, look: { skin: '#e0ac82', hair: '#4a3020', hairStyle: 'long' as const, shirt: '#9b5de5', pants: '#264653', build: 1 } };
}
