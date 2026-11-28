import { tr } from '../i18n';
import { ITEMS } from '../sim/actions';
import { assetScore, health, lifespan, mood, netWorth } from '../sim/attributes';
import { ACCOUNTS, BIG_BUYS, bigBuy, buyItem, invest, payDebt, withdraw, type Account } from '../sim/finance';
import { LESSONS } from '../sim/lessons';
import { educationLabel, sceneLabel, vibeLabel } from '../i18n/labels';
import { languageButtons } from './language';
import { LIFE_GOALS, nextLifeGoals } from '../sim/goals';
import { JOBS } from '../sim/life';
import { NEEDS, type GameState, type Need, type SceneId } from '../sim/types';
import { $, h, money, toast } from './dom';

export interface QueueChip {
  icon: string;
  label: string;
  progress: number;
}

export interface HudHandlers {
  setSpeed(n: number): void;
  leave(): void;
  cancel(i: number): void;
  toggleFreeWill(): void;
  changed(): void;
  goal(id: string): void;
  quit(): void;
  save(): void;
  help(): void;
  findMe(): void;
}

const NEED_META: Record<Need, { label: string; icon: string }> = {
  energy: { label: tr("Energy"), icon: '⚡' },
  hunger: { label: tr("Hunger"), icon: '🍎' },
  fun: { label: tr("Fun"), icon: '🎈' },
  social: { label: tr("Social"), icon: '💬' },
  hygiene: { label: tr("Hygiene"), icon: '🫧' },
};

export const ATTR_META = {
  physical: { label: tr("Physical"), icon: '💪', color: '#ff7a7a' },
  appearance: { label: tr("Appearance"), icon: '✨', color: '#ffb86b' },
  intelligence: { label: tr("Intelligence"), icon: '🧠', color: '#7ab8ff' },
  eq: { label: tr("EQ"), icon: '💛', color: '#ffd84d' },
  assets: { label: tr("Assets"), icon: '💰', color: '#6ee7a8' },
} as const;

type Tab = 'needs' | 'attrs' | 'people' | 'journal' | 'money';

export function createHud(s0: () => GameState, on: HudHandlers) {
  const root = $('#hud');
  root.hidden = false;
  root.replaceChildren();
  let tab: Tab = 'needs';
  let open = false;

  // Top-left: one compact panel with the place, its countdown, and a 🎯 button whose list drops down on demand.
  const clock = h('span', { class: 'clock' });
  const where = h('div', { class: 'where' });
  const queue = h('div', { class: 'queue' });
  let lastDone = -1;
  const goalsList = h('div', { class: 'goal-list' });
  const goalsCount = h('span', { class: 'goals-count' });
  const goalsFill = h('div', { class: 'goals-bar-fill' });
  const goalsPop = h('div', { class: 'goals-pop panel', hidden: true }, goalsList);
  const goalsBtn = h('button', { class: 'goals-btn', 'aria-expanded': 'false', onclick: () => togglePop(goalsPop, goalsBtn) },
    h('span', null, tr('🎯 Goals')), h('span', { class: 'goals-bar' }, goalsFill), goalsCount, h('span', { class: 'chev' }, '▾'));
  const timerText = h('b', { class: 'timer-text' });
  const timerPart = h('span', { class: 'timer-part' });
  const timerFill = h('div', { class: 'scene-timer-fill' });
  const timer = h('div', { class: 'scene-timer' }, h('div', { class: 'timer-row' }, timerText, timerPart), h('div', { class: 'scene-timer-track' }, timerFill));
  let goalsKey = '';
  const scenePanel = h('div', { class: 'scene-panel panel' }, h('div', { class: 'where-row' }, where, clock), timer, goalsBtn);

  // Top-right: money, play/pause, one fast-forward button, Leave, and a ☰ menu for everything else.
  const cash = h('div', { class: 'cash' });
  let resumeSpeed = 1;
  const playBtn = h('button', { class: 'speed', onclick: () => on.setSpeed(speedNow ? 0 : resumeSpeed) });
  const ffBtn = h('button', { class: 'speed ff', title: tr('Speed'), onclick: () => on.setSpeed(speedNow >= 3 ? 1 : speedNow + 1) });
  let speedNow = 1;
  const leaveBtn = h('button', { class: 'leave', onclick: () => on.leave() }, tr("Leave ➜"));
  const freeWill = h('button', { class: 'menu-item', onclick: () => on.toggleFreeWill() });
  const menuPop = h('div', { class: 'menu-pop panel', hidden: true },
    h('div', { class: 'menu-lang' }, h('span', null, '🌐'), languageButtons(on.save)),
    h('button', { class: 'menu-item', onclick: () => { closePops(); on.help(); } }, tr('❓ How to play')),
    freeWill,
    h('button', { class: 'menu-item', onclick: () => { closePops(); on.quit(); } }, tr('💾 Save & quit')),
  );
  const menuBtn = h('button', { class: 'chip menu-btn', 'aria-expanded': 'false', title: tr('Menu'), onclick: () => togglePop(menuPop, menuBtn) }, '☰');

  root.append(
    h('div', { class: 'topleft-col' }, scenePanel, goalsPop),
    queue,
    h('div', { class: 'topright' }, h('div', { class: 'panel row' }, cash, playBtn, ffBtn, menuBtn), menuPop, leaveBtn),
  );

  const pops: [HTMLElement, HTMLElement][] = [[goalsPop, goalsBtn], [menuPop, menuBtn]];
  function closePops() {
    for (const [p, b] of pops) {
      p.hidden = true;
      b.setAttribute('aria-expanded', 'false');
    }
  }
  function togglePop(pop: HTMLElement, btn: HTMLElement) {
    const show = pop.hidden;
    closePops();
    pop.hidden = !show;
    btn.setAttribute('aria-expanded', String(show));
  }
  // Tapping the scene closes any open dropdown.
  document.getElementById('viewport')?.addEventListener('pointerdown', closePops);

  const face = h('button', { class: 'face', title: tr("Find me"), onclick: () => on.findMe() });
  const tabs = h('div', { class: 'tabs' });
  const body = h('div', { class: 'tabbody' });
  const handle = h('button', { class: 'handle', onclick: () => { open = !open; drawer.classList.toggle('open', open); } }, '');
  const drawer = h('div', { class: 'drawer panel' }, handle, h('div', { class: 'drawer-head' }, face, tabs), body);
  root.append(drawer);

  const TABS: [Tab, string][] = [['needs', tr('❤️ Needs')], ['attrs', tr('📊 Stats')], ['people', tr('👥 People')], ['journal', tr('📓 Journal')], ['money', tr('💰 Money')]];
  function renderTabs() {
    tabs.replaceChildren(...TABS.map(([id, label]) => h('button', { class: `tab ${tab === id && open ? 'on' : ''}`, onclick: () => {
      open = !(open && tab === id);
      tab = id;
      drawer.classList.toggle('open', open);
      renderTabs();
      renderBody();
    } }, label)));
  }

  function bar(pct: number, color: string, label: string, icon: string, extra = '') {
    const p = Math.max(0, Math.min(100, pct));
    const c = color || (p > 60 ? '#6ee7a8' : p > 30 ? '#ffd84d' : '#ff7a7a');
    return h('div', { class: 'bar' }, h('span', { class: 'bar-label' }, `${icon} ${label}`), h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${p}%;background:${c}` })), h('span', { class: 'bar-val' }, extra || String(Math.round(p))));
  }

  function renderBody() {
    const s = s0();
    switch (tab) {
      case 'needs': {
        const rows = NEEDS.map((k) => bar(s.needs[k], '', NEED_META[k].label, NEED_META[k].icon));
        if (s.impairment > 1) rows.unshift(bar(s.impairment, '#c77dff', tr('Impairment'), '🌀'));
        const tags = [];
        if (s.flags.includes('hungover')) tags.push(tr('🤕 Hungover'));
        if (s.sleepDebt > 1) tags.push(tr('😵 Sleep debt ×{n}', { n: s.sleepDebt }));
        if (s.flags.includes('vapes')) tags.push(tr('💨 Nicotine habit'));
        if (s.flags.includes('addicted')) tags.push(tr('⛓️ Addicted'));
        body.replaceChildren(h('div', { class: 'grid2' }, ...rows), tags.length ? h('div', { class: 'tags' }, ...tags.map((t) => h('span', { class: 'tag bad' }, t))) : '');
        break;
      }
      case 'attrs': {
        const a = s.player.attrs;
        const rows = (['physical', 'appearance', 'intelligence', 'eq'] as const).map((k) => bar(a[k], ATTR_META[k].color, ATTR_META[k].label, ATTR_META[k].icon, a[k].toFixed(1)));
        rows.push(bar(assetScore(s), ATTR_META.assets.color, tr('Assets'), '💰', money(netWorth(s))));
        const job = s.job ? JOBS.find((j) => j.id === s.job)?.title : s.player.age >= 15 ? tr('Part-time café') : '—';
        body.replaceChildren(
          h('div', { class: 'grid2' }, ...rows),
          h('div', { class: 'facts' },
            h('span', null, tr("🎂 Age {floor}", { floor: Math.floor(s.player.age) })),
            h('span', null, tr("❤️ Health {round}", { round: Math.round(health(s)) })),
            h('span', null, tr("⏳ Life expectancy ~{round}", { round: Math.round(lifespan(s)) })),
            s.stage === 'teen' ? h('span', null, tr("🎒 GPA {toFixed}", { toFixed: s.gpa.toFixed(2) })) : h('span', null, `🎓 ${educationLabel(s.education)}`),
            h('span', null, `💼 ${job}`),
            ...s.flags.filter((f) => ['record', 'teenParent', 'sti', 'leakedPhoto', 'cheated', 'suspended', 'injured', 'creditCard'].includes(f)).map((f) => h('span', { class: 'tag bad' }, FLAG_LABEL[f] ?? f)),
          ),
        );
        break;
      }
      case 'people': {
        const known = s.npcs.filter((n) => n.friendship !== 0 || n.romance > 0).sort((x, y) => y.friendship - x.friendship);
        body.replaceChildren(
          known.length
            ? h('div', { class: 'people' }, ...known.map((n) => h('div', { class: 'person' },
                h('div', { class: 'avatar-dot', style: `background:${n.look.shirt};border-color:${n.look.hair}` }, n.name[0]),
                h('div', { class: 'pinfo' },
                  h('b', null, n.name, n.dating ? ' 💕' : ''),
                  h('small', null, `${relLabel(n.friendship)} · ${vibeLabel(n.vibe)}`),
                  h('div', { class: 'mini' }, `💪${Math.round(n.attrs.physical)} ✨${Math.round(n.attrs.appearance)} 🧠${Math.round(n.attrs.intelligence)} 💛${Math.round(n.attrs.eq)}`),
                  h('div', { class: 'bar-track thin' }, h('div', { class: 'bar-fill', style: `width:${Math.max(0, n.friendship)}%;background:${n.friendship < 0 ? '#ff7a7a' : '#ff8fd1'}` })),
                ),
              )))
            : h('p', { class: 'muted' }, tr("Tap on people in a scene to meet them. Friends influence who you become.")),
        );
        break;
      }
      case 'journal':
        body.replaceChildren(
          h('h4', null, tr("Life goals · {length}/{length2}", { length: s.lifeGoalsDone.length, length2: LIFE_GOALS.length })),
          h('div', { class: 'life-goals' }, ...LIFE_GOALS.map((g) => {
            const done = s.lifeGoalsDone.includes(g.id);
            const p = done ? 1 : Math.max(0, Math.min(1, g.progress(s)));
            return h('div', { class: `life-goal ${done ? 'done' : ''}` }, h('span', null, done ? '🏆' : g.icon), h('div', null, h('b', null, g.text), h('div', { class: 'bar-track thin' }, h('div', { class: 'bar-fill', style: `width:${p * 100}%;background:${done ? '#ffd84d' : '#7ab8ff'}` }))));
          })),
          h('h4', null, tr("Lessons")),
          h('p', { class: 'muted' }, tr("Lessons learned: {length} / {length2}", { length: s.lessons.length, length2: LESSONS.length })),
          h('div', { class: 'lessons' }, ...LESSONS.map((l) => (s.lessons.includes(l.id) ? h('details', { class: 'lesson' }, h('summary', null, `${l.icon} ${l.title}`), h('p', null, l.text)) : h('div', { class: 'lesson locked' }, '🔒 ???')))),
          h('h4', null, tr("Life story")),
          h('ul', { class: 'log' }, ...s.log.slice(-14).reverse().map((e) => h('li', { class: e.tone }, h('b', null, tr("Age {floor}", { floor: Math.floor(e.age) })), ' ', e.text))),
        );
        break;
      case 'money': {
        const amt = (n: number) => Math.min(n, Math.floor(s.money));
        const act = (fn: () => boolean, ok: string) => () => { if (fn()) { toast(ok, 'good'); on.changed(); } else toast(tr("Not enough money."), 'bad'); renderBody(); };
        body.replaceChildren(
          h('div', { class: 'facts' }, h('span', null, tr("💵 Cash {money}", { money: money(s.money) })), h('span', null, tr("📊 Net worth {money}", { money: money(netWorth(s)) })), s.holdings.debt > 0 ? h('span', { class: 'tag bad' }, tr("Debt {money}", { money: money(s.holdings.debt) })) : ''),
          h('p', { class: 'muted' }, tr("Cash never grows. Investments grow as time passes — especially in later life when years fly by.")),
          ...ACCOUNTS.map((a) => h('div', { class: 'acct' },
            h('div', null, h('b', null, `${a.icon} ${a.label}`), h('small', null, a.blurb)),
            h('div', { class: 'acct-val' }, money(s.holdings[a.id as Account])),
            h('div', { class: 'row' },
              h('button', { class: 'btn sm', onclick: act(() => invest(s, a.id, amt(50)), tr('Invested {amount}', { amount: money(amt(50)) })) }, '+$50'),
              h('button', { class: 'btn sm', onclick: act(() => invest(s, a.id, amt(Math.max(50, s.money / 2))), tr('Invested half your cash')) }, '+½'),
              h('button', { class: 'btn sm ghost', onclick: act(() => withdraw(s, a.id, s.holdings[a.id]), tr('Withdrew all')) }, tr("Sell")),
            ))),
          ...BIG_BUYS.map((b) => h('div', { class: 'acct' },
            h('div', null, h('b', null, `${b.icon} ${b.label}`), h('small', null, `${money(b.price)} · ${b.blurb}${s.player.age < b.minAge ? tr(' (age {n}+)', { n: b.minAge }) : ''}`)),
            h('div', { class: 'acct-val' }, s.holdings[b.id] > 0 ? money(s.holdings[b.id]) : '—'),
            h('button', { class: 'btn sm', disabled: s.holdings[b.id] > 0 || s.player.age < b.minAge || s.money < b.price, onclick: act(() => bigBuy(s, b.id), tr('Bought: {item}', { item: b.label })) }, tr("Buy")),
          )),
          s.holdings.debt > 0 && s.money > 0 ? h('button', { class: 'btn', onclick: act(() => payDebt(s), tr('Paid down debt')) }, tr("Pay down debt ({money})", { money: money(Math.min(s.money, s.holdings.debt)) })) : '',
          h('h4', null, tr('🛋️ Buy for home')),
          h('p', { class: 'muted' }, tr("Furniture appears at home and unlocks new actions there.")),
          h('div', { class: 'shop' }, ...ITEMS.map((it) => {
            const owned = s.ownedItems.includes(it.id);
            return h('div', { class: `item ${owned ? 'owned' : ''}` },
              h('div', { class: 'item-icon' }, it.icon),
              h('b', null, it.label),
              h('small', null, it.blurb),
              h('button', { class: 'btn sm', disabled: owned || s.money < it.price, onclick: () => { if (buyItem(s, it.id)) { toast(tr("{icon} {label} delivered home!", { icon: it.icon, label: it.label }), 'good'); on.changed(); } renderBody(); } }, owned ? tr("Owned") : money(it.price)),
            );
          })),
        );
        break;
      }
    }
  }

  let lastBody = 0;
  return {
    root,
    refreshBody: renderBody,
    update(s: GameState, info: { scene: string; sceneId: SceneId | undefined; slot: string; speed: number; minutesLeft: number; minutesTotal: number; part: number; parts: number; queue: QueueChip[] }) {
      const hh = Math.floor(s.clock / 60) % 24;
      const mm = Math.floor(s.clock % 60);
      clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      clock.title = tr('{time} · Day {day} · Age {age}', { time: clock.textContent, day: s.day, age: Math.floor(s.player.age) });
      where.replaceChildren(h('b', null, info.scene), h('span', { class: 'pill' }, info.slot));
      const left = Math.max(0, Math.ceil(info.minutesLeft));
      timerText.textContent = tr('⏳ {time} left here', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
      timerPart.textContent = tr('Part {n} of {total}', { n: info.part, total: info.parts });
      timerFill.style.width = `${(100 * Math.max(0, info.minutesLeft)) / info.minutesTotal}%`;
      timer.classList.toggle('low', left <= 30);
      cash.textContent = `💵 ${money(s.money)}`;
      speedNow = info.speed;
      if (info.speed) resumeSpeed = info.speed;
      playBtn.textContent = info.speed ? '⏸' : '▶';
      playBtn.title = info.speed ? tr('Pause') : tr('Play');
      playBtn.classList.toggle('on', info.speed === 0);
      ffBtn.textContent = `⏩ ${info.speed || resumeSpeed}×`;
      freeWill.textContent = s.freeWill ? tr('🤖 Free will: on') : tr('🤖 Free will: off');
      const m = mood(s.needs);
      face.textContent = s.impairment > 40 ? '🥴' : m > 0.75 ? '😄' : m > 0.55 ? '🙂' : m > 0.35 ? '😐' : m > 0.2 ? '😟' : '😫';
      queue.replaceChildren(...info.queue.map((q, i) => h('button', { class: 'qchip', title: tr("{label} (tap to cancel)", { label: q.label }), onclick: () => on.cancel(i), style: `--p:${Math.round(q.progress * 100)}%` }, q.icon)));
      const key = s.dailyGoals.map((g) => `${g.progress}${g.done}`).join('|');
      if (key !== goalsKey) {
        goalsKey = key;
        const done = s.dailyGoals.filter((g) => g.done).length;
        const total = s.dailyGoals.length;
        goalsCount.textContent = tr('{done}/{total} done', { done, total });
        goalsFill.style.width = `${total ? (100 * done) / total : 0}%`;
        goalsBtn.classList.toggle('all-done', total > 0 && done === total);
        if (lastDone >= 0 && done > lastDone) {
          goalsBtn.classList.remove('pulse');
          void goalsBtn.offsetWidth;
          goalsBtn.classList.add('pulse');
        }
        lastDone = done;
        goalsList.replaceChildren(...s.dailyGoals.map((g) => goalRow(g, (id) => { closePops(); on.goal(id); }, info.sceneId)));
        const next = nextLifeGoals(s, 1)[0];
        if (next) goalsList.append(h('div', { class: 'goal life' }, h('span', null, '🏆'), h('span', null, tr("Next life goal: {text}", { text: next.text }))));
      }
      const now = performance.now();
      if ((tab === 'needs' || tab === 'attrs') && now - lastBody > 400) {
        lastBody = now;
        renderBody();
      }
    },
    init() {
      renderTabs();
      renderBody();
    },
    hide() {
      root.hidden = true;
    },
    show() {
      root.hidden = false;
    },
  };
}

export type Hud = ReturnType<typeof createHud>;

function goalRow(g: GameState['dailyGoals'][number], onGo: (id: string) => void, here?: SceneId) {
  const elsewhere = !g.done && g.scene && here && g.scene !== here;
  return h('button', { class: `goal ${g.done ? 'done' : ''} ${elsewhere ? 'later' : ''}`, title: g.done ? tr("Done!") : tr("Tap to do this now"), onclick: () => onGo(g.id) },
    h('span', { class: 'goal-check' }, g.done ? '✅' : g.icon),
    h('span', { class: 'goal-text' }, tr(g.text), elsewhere ? h('small', { class: 'goal-where' }, tr('📍 {place}', { place: sceneLabel(g.scene!) })) : ''),
    g.target > 1 && !g.done ? h('span', { class: 'goal-count' }, `${g.progress}/${g.target}`) : '',
    g.done ? '' : h('span', { class: 'goal-go' }, '▶'),
  );
}

const FLAG_LABEL: Record<string, string> = {
  record: tr('🚨 Criminal record'), teenParent: tr('👶 Young parent'), sti: tr('🩺 STI'), leakedPhoto: tr('📸 Leaked photo'), cheated: tr('📝 Caught cheating'), suspended: tr('🚫 Suspended'), injured: tr('🩹 Injured'), creditCard: tr('💳 Credit card debt'),
};

function relLabel(f: number) {
  if (f >= 70) return tr("Best friend");
  if (f >= 30) return tr("Friend");
  if (f >= 10) return tr("Acquaintance");
  if (f < -20) return tr("Enemy");
  if (f < 0) return tr("Dislikes you");
  return tr("Stranger");
}

