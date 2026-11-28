import { tr } from '../i18n';
import * as THREE from 'three';
import { assetScore, legacyScore, netWorth } from '../sim/attributes';
import { LESSONS, LESSON_BY_ID } from '../sim/lessons';
import { commitPlan, optionsFor, PLAYER_CHOICE_SLOTS, slotsToday, suggestPicks, type Boost, type PlanOption } from '../sim/planner';
import { EYES, HAIRS, HAIR_STYLES, PANTS, SHIRTS, SKINS } from '../sim/state';
import { ATTRS, type GameState, type Gender, type Look, type Slot } from '../sim/types';
import { attrLabel, hairStyleLabel, sceneLabel } from '../i18n/labels';
import { makeDailyGoals } from '../sim/goals';
import { languageButtons, languageSegment } from './language';
import { openLifePanel } from './lifePanel';
import { createAvatar } from '../world/avatar';
import { ATTR_META } from './hud';
import { $, h, money } from './dom';

const overlay = () => $('#overlay');

export function titleScreen(hasSave: boolean, onNew: () => void, onContinue: () => void) {
  overlay().replaceChildren(
    h('div', { class: 'scrim title-screen' },
      h('div', { class: 'title-card' },
        h('div', { class: 'logo' }, h('span', null, tr("Life")), h('span', { class: 'accent' }, tr("Sim"))),
        h('p', { class: 'tagline' }, tr("Every day is a choice. Every choice shapes a life.")),
        h('div', { class: 'title-btns' },
          hasSave ? h('button', { class: 'btn primary big', onclick: onContinue }, tr("▶ Continue life")) : '',
          h('button', { class: `btn ${hasSave ? '' : 'primary'} big`, onclick: onNew }, tr("✨ Start a new life")),
        ),
        languageSegment(),
        h('div', { class: 'how' },
          h('div', null, tr("🗓️ Plan each day")),
          h('div', null, tr("👆 Tap people & things")),
          h('div', null, tr("📈 Grow 5 attributes")),
          h('div', null, tr("📓 Learn life lessons")),
        ),
      ),
    ),
  );
}

const SLOT_LABEL: Record<Slot, string> = { morning: tr('🌅 Morning'), afternoon: tr('☀️ Afternoon'), evening: tr('🌇 Evening'), night: tr('🌙 Night') };

export function creatorScreen(onDone: (p: { name: string; gender: Gender; look: Look }) => void) {
  let gender: Gender = 'female';
  const look: Look = { skin: SKINS[1], hair: HAIRS[1], hairStyle: 'long', shirt: SHIRTS[4], pants: PANTS[0], build: 1, accessory: 'backpack', eyes: EYES[0] };
  const canvasHost = h('div', { class: 'preview' });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  cam.position.set(0, 1.55, 4.6);
  cam.lookAt(0, 1.1, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6a5acd', 1.4));
  const key = new THREE.DirectionalLight('#fff1dc', 2.2);
  key.position.set(2, 4, 3);
  scene.add(key);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.15, 40), new THREE.MeshStandardMaterial({ color: '#3a4378', roughness: 0.5 }));
  pedestal.position.y = -0.075;
  scene.add(pedestal);
  const avatar = createAvatar(look, gender, true);
  scene.add(avatar.root);
  canvasHost.append(renderer.domElement);
  let alive = true;
  const t0 = performance.now();
  const loop = () => {
    if (!alive) return;
    const t = (performance.now() - t0) / 1000;
    const w = canvasHost.clientWidth || 300;
    const hgt = canvasHost.clientHeight || 300;
    renderer.setSize(w, hgt, false);
    cam.aspect = w / hgt;
    cam.updateProjectionMatrix();
    avatar.root.rotation.y = Math.sin(t * 0.5) * 0.35;
    avatar.update(0.016, t, Math.floor(t / 4) % 3 === 2 ? 'dance' : 'idle');
    renderer.render(scene, cam);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const refresh = () => avatar.setLook(look, gender);
  const swatches = (colors: string[], key: 'skin' | 'hair' | 'shirt' | 'pants' | 'eyes') =>
    h('div', { class: 'swatches' }, ...colors.map((c) => {
      const b = h('button', { class: `swatch ${look[key] === c ? 'on' : ''}`, style: `background:${c}`, onclick: () => { look[key] = c; refresh(); b.parentElement!.querySelectorAll('.swatch').forEach((x) => x.classList.remove('on')); b.classList.add('on'); } });
      return b;
    }));
  const name = h('input', { class: 'name', value: 'Alex', maxlength: 14, placeholder: tr('Your name') });
  const seg = <T extends string>(vals: T[], cur: () => T, set: (v: T) => void, label: (v: T) => string) => {
    const wrap = h('div', { class: 'seg' });
    const draw = () => wrap.replaceChildren(...vals.map((v) => h('button', { class: cur() === v ? 'on' : '', onclick: () => { set(v); refresh(); draw(); } }, label(v))));
    draw();
    return Object.assign(wrap, { redraw: draw });
  };
  let hairPicked = false;
  const styleSeg = seg(HAIR_STYLES, () => look.hairStyle, (v) => {
    look.hairStyle = v;
    hairPicked = true;
  }, hairStyleLabel);

  overlay().replaceChildren(
    h('div', { class: 'scrim creator' },
      h('div', { class: 'creator-card card' },
        h('h2', null, tr("Create your teen")),
        h('p', { class: 'muted' }, tr("You start at 14, in your first year of high school.")),
        h('div', { class: 'creator-body' },
          canvasHost,
          h('div', { class: 'creator-form' },
            h('label', { class: 'field' }, tr("Name"), name),
            h('div', { class: 'field', role: 'group' }, tr("Gender"), seg<Gender>(['female', 'male'], () => gender, (v) => {
              gender = v;
              if (!hairPicked) {
                look.hairStyle = v === 'female' ? 'long' : 'short';
                styleSeg.redraw();
              }
            }, (v) => (v === 'female' ? tr('♀ Female') : tr('♂ Male')))),
            h('div', { class: 'field', role: 'group' }, tr("Skin"), swatches(SKINS, 'skin')),
            h('div', { class: 'field', role: 'group' }, tr("Hair"), swatches(HAIRS, 'hair')),
            h('div', { class: 'field', role: 'group' }, tr("Eyes"), swatches(EYES, 'eyes')),
            h('div', { class: 'field', role: 'group' }, tr("Style"), styleSeg),
            h('div', { class: 'field', role: 'group' }, tr("Glasses"), seg<NonNullable<Look['glasses']>>(['none', 'round', 'square', 'sun'], () => look.glasses ?? 'none', (v) => (look.glasses = v), (v) => ({ none: tr('None'), round: tr('👓 Round'), square: tr('🤓 Square'), sun: tr('🕶️ Shades') })[v])),
            h('div', { class: 'field', role: 'group' }, tr("Top"), swatches(SHIRTS, 'shirt')),
            h('div', { class: 'field', role: 'group' }, tr("Bottoms"), swatches(PANTS, 'pants')),
            h('div', { class: 'field', role: 'group' }, tr("Extra"), seg<NonNullable<Look['accessory']>>(['backpack', 'headphones', 'cap', 'none'], () => look.accessory ?? 'none', (v) => (look.accessory = v), (v) => ({ backpack: tr('🎒 Backpack'), headphones: tr('🎧 Phones'), cap: tr('🧢 Cap'), glasses: tr('👓 Glasses'), none: tr('None') })[v] ?? v)),
            h('div', { class: 'field', role: 'group' }, tr("Build"), seg(['0.9', '1', '1.12'], () => String(look.build), (v) => (look.build = Number(v)), (v) => ({ '0.9': tr('Slim'), '1': tr('Average'), '1.12': tr('Broad') })[v] ?? v)),
          ),
        ),
        h('button', { class: 'btn primary big', onclick: () => { alive = false; renderer.dispose(); onDone({ name: (name.value || 'Alex').trim(), gender, look: { ...look } }); } }, tr("Begin life →")),
      ),
    ),
  );
}

export function plannerScreen(s: GameState, onDone: () => void, menu: { save(): void; quit(): void }) {
  const slots = slotsToday(s);
  // Pre-pick each part of the day to shore up the weakest attribute; the player can change any of them.
  const suggested = suggestPicks(s, slots);
  const chosen = new Map<Slot, PlanOption>(suggested);
  const cols = h('div', { class: 'plan-cols' });
  const go = h('button', { class: 'btn primary big', disabled: true, onclick: () => { commitPlan(s, slots.map((sl) => chosen.get(sl)!)); onDone(); } }, tr("Start the day →"));
  const weekday = slots.length === 3;
  const goalsPreview = h('div', { class: 'plan-goals' });
  // Phones show the day as an accordion: one part of the day open at a time, the rest collapsed to their pick.
  let open: Slot | null = null;
  const firstOpen = () => slots.find((sl) => !chosen.has(sl)) ?? null;

  const draw = () => {
    cols.replaceChildren(...slots.map((slot) => {
      const opts = optionsFor(s, slot);
      if (!chosen.has(slot)) {
        const req = opts.find((o) => o.required);
        if (req || opts.length === 1) chosen.set(slot, req ?? opts[0]);
      }
      const pick = chosen.get(slot);
      return h('div', { class: `plan-col ${open === slot ? 'open' : ''} ${pick ? 'picked' : ''}` },
        h('button', { class: 'plan-col-head', 'aria-expanded': String(open === slot), onclick: () => { open = open === slot ? null : slot; draw(); } },
          h('h3', null, SLOT_LABEL[slot], PLAYER_CHOICE_SLOTS.includes(slot) ? h('span', { class: 'your-call' }, tr('Your call tonight')) : ''),
          h('span', { class: 'pc-pick' }, pick ? `${pick.icon} ${pick.label}` : tr('Choose…')),
          h('span', { class: 'chev' }, '▾'),
        ),
        ...opts.map((o) => {
          const on = pick === o || (pick?.label === o.label && pick?.scene === o.scene);
          const sug = suggested.get(slot);
          const isSuggested = sug?.suggestedFor && sug.scene === o.scene && sug.label === o.label;
          return h('button', { class: `plan-card ${on ? 'on' : ''} risk${o.risk}`, onclick: () => { chosen.set(slot, o); open = firstOpen(); draw(); } },
            h('div', { class: 'pc-top' }, h('span', { class: 'pc-icon' }, o.icon), h('b', null, o.label)),
            isSuggested ? h('span', { class: 'pc-suggest' }, tr('✨ Suggested: boosts your {attr}', { attr: weakestLabel(sug!.suggestedFor!) })) : '',
            h('small', null, o.desc),
            h('div', { class: 'pc-tags' }, ...o.gains.map((g) => h('span', { class: 'tag' }, g)), o.risk >= 2 ? h('span', { class: 'tag bad' }, o.risk === 3 ? tr("⚠️ High risk") : tr("⚠️ Risky")) : ''),
          );
        }),
      );
    }));
    go.disabled = slots.some((sl) => !chosen.has(sl));
    go.textContent = go.disabled ? tr('Choose your evening first') : tr('Start the day →');
    drawGoals();
  };

  // The day's goals come from the plan, so show them as the plan takes shape.
  const drawGoals = () => {
    const picks = slots.filter((sl) => chosen.has(sl)).map((sl) => chosen.get(sl)!);
    const goals = makeDailyGoals({ ...s, plan: picks.map(({ scene, slot, label, withNpc }) => ({ scene, slot, label, withNpc })) });
    const missing = slots.length - picks.length;
    goalsPreview.replaceChildren(
      h('div', { class: 'plan-goals-head' }, h('b', null, tr("🎯 Today's goals")), h('span', { class: 'muted' }, tr('{n} goals', { n: goals.length }))),
      h('div', { class: 'plan-goals-list' }, ...goals.map((g) => h('div', { class: 'plan-goal' },
        h('span', { class: 'pg-icon' }, g.icon),
        h('span', { class: 'pg-text' }, tr(g.text)),
        h('span', { class: 'pg-where' }, g.scene ? tr('📍 {place}', { place: sceneLabel(g.scene) }) : tr('📍 anywhere')),
      ))),
      missing ? h('p', { class: 'plan-goals-note' }, tr('Pick {n} more to see every goal.', { n: missing })) : '',
    );
  };
  draw();
  open = firstOpen();
  draw();

  overlay().replaceChildren(
    h('div', { class: 'scrim planner' },
      h('div', { class: 'card plan-card-wrap' },
        h('div', { class: 'plan-tools' },
          h('button', { class: 'btn sm', onclick: () => openLifePanel(s) }, tr('📊 My life')),
          languageButtons(menu.save),
          h('button', { class: 'btn sm ghost', onclick: menu.quit }, tr('💾 Save & quit')),
        ),
        h('div', { class: 'plan-head' },
          h('h2', null, tr("Day {day} · {v}", { day: s.day, v: weekday ? tr('School day') : tr('Weekend') })),
          h('span', { class: 'muted' }, tr("Age {floor} · {money} · Pick one plan for each part of the day", { floor: Math.floor(s.player.age), money: money(s.money) })),
          h('p', { class: 'aim' }, tr("🎯 Grow all five — 💪 Physical ✨ Appearance 🧠 Intelligence 💛 EQ 💰 Assets. Each place grows different ones, and each plan comes with goals for the day.")),
          h('div', { class: 'aim-stats' }, ...ATTRS.map((k) => h('span', { class: 'tag' }, `${ATTR_META[k].icon} ${Math.round(s.player.attrs[k])}`)), h('span', { class: 'tag' }, `💰 ${money(netWorth(s))}`)),
        ),
        goalsPreview,
        cols,
        go,
      ),
    ),
  );
}

export function summaryScreen(s: GameState, onDone: () => void) {
  const before = s.report.attrsBefore;
  const rows = ATTRS.map((k) => {
    const d = s.player.attrs[k] - before[k];
    return h('div', { class: 'sum-row' }, h('span', null, `${ATTR_META[k].icon} ${ATTR_META[k].label}`), h('b', null, s.player.attrs[k].toFixed(1)), h('span', { class: d >= 0 ? 'pos' : 'neg' }, `${d >= 0 ? '+' : ''}${d.toFixed(1)}`));
  });
  const dm = netWorth(s) - s.report.moneyBefore;
  rows.push(h('div', { class: 'sum-row' }, h('span', null, tr("💰 Net worth")), h('b', null, money(netWorth(s))), h('span', { class: dm >= 0 ? 'pos' : 'neg' }, `${dm >= 0 ? '+' : ''}${money(dm)}`)));
  overlay().replaceChildren(
    h('div', { class: 'scrim' },
      h('div', { class: 'card summary' },
        h('div', { class: 'card-icon' }, '🌙'),
        h('h2', null, tr("End of day {v}", { v: s.day - 1 })),
        h('div', { class: 'sum-grid' }, ...rows),
        s.dailyGoals.length ? h('div', { class: 'goal-list big' }, ...s.dailyGoals.map((g) => h('div', { class: `goal ${g.done ? 'done' : ''}` }, h('span', null, g.done ? '✅' : '❌'), h('span', { class: 'goal-text' }, tr(g.text))))) : '',
        h('p', { class: 'muted center' }, tr("⭐ {length}/{length2} goals today · {stars} stars this life", { length: s.dailyGoals.filter((g) => g.done).length, length2: s.dailyGoals.length, stars: s.stars })),
        s.report.lines.length ? h('ul', { class: 'log' }, ...s.report.lines.slice(-6).map((l) => h('li', null, l))) : '',
        ...s.report.lessons.map((id) => LESSON_BY_ID[id]).filter(Boolean).map((l) => h('div', { class: 'lesson-pop new' }, h('div', { class: 'lp-head' }, tr("📓 Lesson learned")), h('b', null, `${l.icon} ${l.title}`))),
        h('button', { class: 'btn primary big', onclick: onDone }, tr("Next day →")),
      ),
    ),
  );
}

export function endScreen(s: GameState, onRestart: () => void) {
  const a = s.player.attrs;
  const friends = s.npcs.filter((n) => n.friendship >= 30);
  const score = legacyScore(s);
  overlay().replaceChildren(
    h('div', { class: 'scrim' },
      h('div', { class: 'card end' },
        h('div', { class: 'card-icon' }, '🕊️'),
        h('h2', null, `${s.player.name}, ${Math.floor(s.player.age)}`),
        h('p', { class: 'muted' }, tr("Passed away from {v}.", { v: s.causeOfDeath ?? tr('unknown causes') })),
        h('div', { class: 'legacy' }, h('small', null, tr("Legacy score")), h('b', null, String(score))),
        h('div', { class: 'sum-grid' },
          ...(['physical', 'appearance', 'intelligence', 'eq'] as const).map((k) => h('div', { class: 'sum-row' }, h('span', null, `${ATTR_META[k].icon} ${ATTR_META[k].label}`), h('b', null, a[k].toFixed(0)))),
          h('div', { class: 'sum-row' }, h('span', null, tr("💰 Net worth")), h('b', null, `${money(netWorth(s))} (${Math.round(assetScore(s))})`)),
          h('div', { class: 'sum-row' }, h('span', null, tr("👥 Friends")), h('b', null, String(friends.length))),
          h('div', { class: 'sum-row' }, h('span', null, tr("📓 Lessons")), h('b', null, `${s.lessons.length}/${LESSONS.length}`)),
        ),
        h('h4', null, tr("Your life")),
        h('ul', { class: 'log tall' }, ...s.log.map((e) => h('li', { class: e.tone }, h('b', null, tr("Age {floor}", { floor: Math.floor(e.age) })), ' ', e.text))),
        h('button', { class: 'btn primary big', onclick: onRestart }, tr("Live another life")),
      ),
    ),
  );
}

const weakestLabel = (b: Boost) => (b === 'assets' ? tr('Assets') : attrLabel(b));
