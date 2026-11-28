import { ITEMS } from '../sim/actions';
import { assetScore, health, lifespan, mood, netWorth } from '../sim/attributes';
import { ACCOUNTS, BIG_BUYS, bigBuy, buyItem, invest, payDebt, withdraw, type Account } from '../sim/finance';
import { LESSONS } from '../sim/lessons';
import { LIFE_GOALS, nextLifeGoals } from '../sim/goals';
import { JOBS } from '../sim/life';
import { NEEDS, type GameState, type Need } from '../sim/types';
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
  help(): void;
  findMe(): void;
}

const NEED_META: Record<Need, { label: string; icon: string }> = {
  energy: { label: 'Energy', icon: '⚡' },
  hunger: { label: 'Hunger', icon: '🍎' },
  fun: { label: 'Fun', icon: '🎈' },
  social: { label: 'Social', icon: '💬' },
  hygiene: { label: 'Hygiene', icon: '🫧' },
};

export const ATTR_META = {
  physical: { label: 'Physical', icon: '💪', color: '#ff7a7a' },
  appearance: { label: 'Appearance', icon: '✨', color: '#ffb86b' },
  intelligence: { label: 'Intelligence', icon: '🧠', color: '#7ab8ff' },
  eq: { label: 'EQ', icon: '💛', color: '#ffd84d' },
  assets: { label: 'Assets', icon: '💰', color: '#6ee7a8' },
} as const;

type Tab = 'goals' | 'needs' | 'attrs' | 'people' | 'journal' | 'money' | 'buy';

export function createHud(s0: () => GameState, on: HudHandlers) {
  const root = $('#hud');
  root.hidden = false;
  root.replaceChildren();
  let tab: Tab = 'needs';
  let open = innerWidth >= 700;

  const clock = h('div', { class: 'clock' });
  const where = h('div', { class: 'where' });
  const queue = h('div', { class: 'queue' });
  let goalsOpen = true;
  const goalsList = h('div', { class: 'goal-list' });
  const goalsHead = h('button', { class: 'goals-head', onclick: () => { goalsOpen = !goalsOpen; goalsBox.classList.toggle('closed', !goalsOpen); } });
  const goalsBox = h('div', { class: 'goals panel' }, goalsHead, goalsList);
  let goalsKey = '';
  const cash = h('div', { class: 'cash' });
  const speedBtns = [0, 1, 2, 3].map((n) => h('button', { class: 'speed', 'data-n': n, title: n ? `${n}× speed` : 'Pause', onclick: () => on.setSpeed(n) }, ['⏸', '▶', '▶▶', '▶▶▶'][n]));
  const leaveBtn = h('button', { class: 'leave', onclick: () => on.leave() }, 'Leave ➜');
  const freeWill = h('button', { class: 'chip', onclick: () => on.toggleFreeWill() });
  const menuBtn = h('button', { class: 'chip', onclick: () => on.quit(), title: 'Save & quit' }, '☰');
  const helpBtn = h('button', { class: 'chip', onclick: () => on.help(), title: 'How to play' }, '❓');

  root.append(
    h('div', { class: 'topleft-col' }, h('div', { class: 'topleft panel' }, where, clock), goalsBox),
    queue,
    h('div', { class: 'topright' }, h('div', { class: 'panel row' }, cash, helpBtn, menuBtn), h('div', { class: 'panel row speeds' }, ...speedBtns), h('div', { class: 'row' }, freeWill, leaveBtn)),
  );

  const face = h('button', { class: 'face', title: 'Find me', onclick: () => on.findMe() });
  const tabs = h('div', { class: 'tabs' });
  const body = h('div', { class: 'tabbody' });
  const handle = h('button', { class: 'handle', onclick: () => { open = !open; drawer.classList.toggle('open', open); } }, '');
  const drawer = h('div', { class: `drawer panel ${open ? 'open' : ''}` }, handle, h('div', { class: 'drawer-head' }, face, tabs), body);
  root.append(drawer);

  const TABS: [Tab, string][] = [['goals', '🎯 Goals'], ['needs', '❤️ Needs'], ['attrs', '📊 Stats'], ['people', '👥 People'], ['journal', '📓 Journal'], ['money', '💰 Money'], ['buy', '🛋️ Buy']];
  function renderTabs() {
    tabs.replaceChildren(...TABS.map(([id, label]) => h('button', { class: `tab ${tab === id ? 'on' : ''}`, onclick: () => { tab = id; open = true; drawer.classList.add('open'); renderTabs(); renderBody(); } }, label)));
  }

  function bar(pct: number, color: string, label: string, icon: string, extra = '') {
    const p = Math.max(0, Math.min(100, pct));
    const c = color || (p > 60 ? '#6ee7a8' : p > 30 ? '#ffd84d' : '#ff7a7a');
    return h('div', { class: 'bar' }, h('span', { class: 'bar-label' }, `${icon} ${label}`), h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${p}%;background:${c}` })), h('span', { class: 'bar-val' }, extra || String(Math.round(p))));
  }

  function renderBody() {
    const s = s0();
    switch (tab) {
      case 'goals': {
        const today = s.dailyGoals;
        body.replaceChildren(
          h('p', { class: 'muted' }, 'Your aim: grow all five attributes (💪 ✨ 🧠 💛 💰), make real friends, and avoid the choices that can wreck a life. Balance beats maxing one stat.'),
          h('h4', null, `Today · ${today.filter((g) => g.done).length}/${today.length} done · ⭐ ${s.stars} total`),
          h('div', { class: 'goal-list big' }, ...today.map((g) => goalRow(g, on.goal))),
          h('h4', null, `Life goals · ${s.lifeGoalsDone.length}/${LIFE_GOALS.length}`),
          h('div', { class: 'life-goals' }, ...LIFE_GOALS.map((g) => {
            const done = s.lifeGoalsDone.includes(g.id);
            const p = done ? 1 : Math.max(0, Math.min(1, g.progress(s)));
            return h('div', { class: `life-goal ${done ? 'done' : ''}` }, h('span', null, done ? '🏆' : g.icon), h('div', null, h('b', null, g.text), h('div', { class: 'bar-track thin' }, h('div', { class: 'bar-fill', style: `width:${p * 100}%;background:${done ? '#ffd84d' : '#7ab8ff'}` }))));
          })),
        );
        break;
      }
      case 'needs': {
        const rows = NEEDS.map((k) => bar(s.needs[k], '', NEED_META[k].label, NEED_META[k].icon));
        if (s.impairment > 1) rows.unshift(bar(s.impairment, '#c77dff', 'Impairment', '🌀'));
        const tags = [];
        if (s.flags.includes('hungover')) tags.push('🤕 Hungover');
        if (s.sleepDebt > 1) tags.push(`😵 Sleep debt ×${s.sleepDebt}`);
        if (s.flags.includes('vapes')) tags.push('💨 Nicotine habit');
        if (s.flags.includes('addicted')) tags.push('⛓️ Addicted');
        body.replaceChildren(h('div', { class: 'grid2' }, ...rows), tags.length ? h('div', { class: 'tags' }, ...tags.map((t) => h('span', { class: 'tag bad' }, t))) : '');
        break;
      }
      case 'attrs': {
        const a = s.player.attrs;
        const rows = (['physical', 'appearance', 'intelligence', 'eq'] as const).map((k) => bar(a[k], ATTR_META[k].color, ATTR_META[k].label, ATTR_META[k].icon, a[k].toFixed(1)));
        rows.push(bar(assetScore(s), ATTR_META.assets.color, 'Assets', '💰', money(netWorth(s))));
        const job = s.job ? JOBS.find((j) => j.id === s.job)?.title : s.player.age >= 15 ? 'Part-time café' : '—';
        body.replaceChildren(
          h('div', { class: 'grid2' }, ...rows),
          h('div', { class: 'facts' },
            h('span', null, `🎂 Age ${Math.floor(s.player.age)}`),
            h('span', null, `❤️ Health ${Math.round(health(s))}`),
            h('span', null, `⏳ Life expectancy ~${Math.round(lifespan(s))}`),
            s.stage === 'teen' ? h('span', null, `🎒 GPA ${s.gpa.toFixed(2)}`) : h('span', null, `🎓 ${s.education}`),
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
                  h('small', null, `${relLabel(n.friendship)} · ${n.vibe}`),
                  h('div', { class: 'mini' }, `💪${Math.round(n.attrs.physical)} ✨${Math.round(n.attrs.appearance)} 🧠${Math.round(n.attrs.intelligence)} 💛${Math.round(n.attrs.eq)}`),
                  h('div', { class: 'bar-track thin' }, h('div', { class: 'bar-fill', style: `width:${Math.max(0, n.friendship)}%;background:${n.friendship < 0 ? '#ff7a7a' : '#ff8fd1'}` })),
                ),
              )))
            : h('p', { class: 'muted' }, 'Tap on people in a scene to meet them. Friends influence who you become.'),
        );
        break;
      }
      case 'journal':
        body.replaceChildren(
          h('p', { class: 'muted' }, `Lessons learned: ${s.lessons.length} / ${LESSONS.length}`),
          h('div', { class: 'lessons' }, ...LESSONS.map((l) => (s.lessons.includes(l.id) ? h('details', { class: 'lesson' }, h('summary', null, `${l.icon} ${l.title}`), h('p', null, l.text)) : h('div', { class: 'lesson locked' }, '🔒 ???')))),
          h('h4', null, 'Life story'),
          h('ul', { class: 'log' }, ...s.log.slice(-14).reverse().map((e) => h('li', { class: e.tone }, h('b', null, `Age ${Math.floor(e.age)}`), ' ', e.text))),
        );
        break;
      case 'money': {
        const amt = (n: number) => Math.min(n, Math.floor(s.money));
        const act = (fn: () => boolean, ok: string) => () => { if (fn()) { toast(ok, 'good'); on.changed(); } else toast('Not enough money.', 'bad'); renderBody(); };
        body.replaceChildren(
          h('div', { class: 'facts' }, h('span', null, `💵 Cash ${money(s.money)}`), h('span', null, `📊 Net worth ${money(netWorth(s))}`), s.holdings.debt > 0 ? h('span', { class: 'tag bad' }, `Debt ${money(s.holdings.debt)}`) : ''),
          h('p', { class: 'muted' }, 'Cash never grows. Investments grow as time passes — especially in later life when years fly by.'),
          ...ACCOUNTS.map((a) => h('div', { class: 'acct' },
            h('div', null, h('b', null, `${a.icon} ${a.label}`), h('small', null, a.blurb)),
            h('div', { class: 'acct-val' }, money(s.holdings[a.id as Account])),
            h('div', { class: 'row' },
              h('button', { class: 'btn sm', onclick: act(() => invest(s, a.id, amt(50)), `Invested ${money(amt(50))}`) }, '+$50'),
              h('button', { class: 'btn sm', onclick: act(() => invest(s, a.id, amt(Math.max(50, s.money / 2))), 'Invested half your cash') }, '+½'),
              h('button', { class: 'btn sm ghost', onclick: act(() => withdraw(s, a.id, s.holdings[a.id]), 'Withdrew all') }, 'Sell'),
            ))),
          ...BIG_BUYS.map((b) => h('div', { class: 'acct' },
            h('div', null, h('b', null, `${b.icon} ${b.label}`), h('small', null, `${money(b.price)} · ${b.blurb}${s.player.age < b.minAge ? ` (age ${b.minAge}+)` : ''}`)),
            h('div', { class: 'acct-val' }, s.holdings[b.id] > 0 ? money(s.holdings[b.id]) : '—'),
            h('button', { class: 'btn sm', disabled: s.holdings[b.id] > 0 || s.player.age < b.minAge || s.money < b.price, onclick: act(() => bigBuy(s, b.id), `Bought: ${b.label}`) }, 'Buy'),
          )),
          s.holdings.debt > 0 && s.money > 0 ? h('button', { class: 'btn', onclick: act(() => payDebt(s), 'Paid down debt') }, `Pay down debt (${money(Math.min(s.money, s.holdings.debt))})`) : '',
        );
        break;
      }
      case 'buy':
        body.replaceChildren(
          h('p', { class: 'muted' }, 'Furniture appears at home and unlocks new actions there.'),
          h('div', { class: 'shop' }, ...ITEMS.map((it) => {
            const owned = s.ownedItems.includes(it.id);
            return h('div', { class: `item ${owned ? 'owned' : ''}` },
              h('div', { class: 'item-icon' }, it.icon),
              h('b', null, it.label),
              h('small', null, it.blurb),
              h('button', { class: 'btn sm', disabled: owned || s.money < it.price, onclick: () => { if (buyItem(s, it.id)) { toast(`${it.icon} ${it.label} delivered home!`, 'good'); on.changed(); } renderBody(); } }, owned ? 'Owned' : money(it.price)),
            );
          })),
        );
        break;
    }
  }

  let lastBody = 0;
  return {
    root,
    refreshBody: renderBody,
    update(s: GameState, info: { scene: string; slot: string; speed: number; minutesLeft: number; queue: QueueChip[] }) {
      const hh = Math.floor(s.clock / 60) % 24;
      const mm = Math.floor(s.clock % 60);
      clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · Day ${s.day} · Age ${Math.floor(s.player.age)}`;
      where.replaceChildren(h('b', null, info.scene), h('span', { class: 'pill' }, info.slot), h('span', { class: 'left' }, `${Math.ceil(info.minutesLeft / 60 * 10) / 10}h left`));
      cash.textContent = `💵 ${money(s.money)}`;
      for (const b of speedBtns) b.classList.toggle('on', Number(b.dataset.n) === info.speed);
      freeWill.textContent = s.freeWill ? '🤖 Free will: on' : '🤖 Free will: off';
      const m = mood(s.needs);
      face.textContent = s.impairment > 40 ? '🥴' : m > 0.75 ? '😄' : m > 0.55 ? '🙂' : m > 0.35 ? '😐' : m > 0.2 ? '😟' : '😫';
      queue.replaceChildren(...info.queue.map((q, i) => h('button', { class: 'qchip', title: `${q.label} (tap to cancel)`, onclick: () => on.cancel(i), style: `--p:${Math.round(q.progress * 100)}%` }, q.icon)));
      const key = s.dailyGoals.map((g) => `${g.progress}${g.done}`).join('|');
      if (key !== goalsKey) {
        goalsKey = key;
        const done = s.dailyGoals.filter((g) => g.done).length;
        goalsHead.textContent = `🎯 Today's goals ${done}/${s.dailyGoals.length} ${goalsOpen ? '▾' : '▸'}`;
        goalsList.replaceChildren(...s.dailyGoals.map((g) => goalRow(g, on.goal)));
        const next = nextLifeGoals(s, 1)[0];
        if (next) goalsList.append(h('div', { class: 'goal life' }, h('span', null, '🏆'), h('span', null, `Next life goal: ${next.text}`)));
        if (tab === 'goals') renderBody();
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

function goalRow(g: GameState['dailyGoals'][number], onGo: (id: string) => void) {
  return h('button', { class: `goal ${g.done ? 'done' : ''}`, title: g.done ? 'Done!' : 'Tap to do this now', onclick: () => onGo(g.id) },
    h('span', { class: 'goal-check' }, g.done ? '✅' : g.icon),
    h('span', { class: 'goal-text' }, g.text),
    g.target > 1 && !g.done ? h('span', { class: 'goal-count' }, `${g.progress}/${g.target}`) : '',
    g.done ? '' : h('span', { class: 'goal-go' }, '▶'),
  );
}

const FLAG_LABEL: Record<string, string> = {
  record: '🚨 Criminal record', teenParent: '👶 Young parent', sti: '🩺 STI', leakedPhoto: '📸 Leaked photo', cheated: '📝 Caught cheating', suspended: '🚫 Suspended', injured: '🩹 Injured', creditCard: '💳 Credit card debt',
};

function relLabel(f: number) {
  if (f >= 70) return 'Best friend';
  if (f >= 30) return 'Friend';
  if (f >= 10) return 'Acquaintance';
  if (f < -20) return 'Enemy';
  if (f < 0) return 'Dislikes you';
  return 'Stranger';
}

