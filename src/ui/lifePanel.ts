import { tr } from '../i18n';
import { educationLabel, vibeLabel } from '../i18n/labels';
import { ITEMS } from '../sim/actions';
import { assetScore, health, lifespan, netWorth } from '../sim/attributes';
import { ACCOUNTS, BIG_BUYS, bigBuy, buyItem, invest, payDebt, withdraw, type Account } from '../sim/finance';
import { LIFE_GOALS } from '../sim/goals';
import { LESSONS } from '../sim/lessons';
import { JOBS } from '../sim/life';
import { NEEDS, type GameState, type Need } from '../sim/types';
import { h, money, toast } from './dom';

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

type Tab = 'attrs' | 'needs' | 'people' | 'journal' | 'money';

/**
 * "My life": stats, needs, friends, journal and money in one sheet. Opened from the day planner so the
 * scene screen can stay focused on time, goals and leaving.
 */
export function openLifePanel(s: GameState, onChanged: () => void = () => {}) {
  document.querySelector('.life-modal')?.remove();
  let tab: Tab = 'attrs';
  const tabs = h('div', { class: 'tabs' });
  const body = h('div', { class: 'tabbody' });
  const on = { changed: onChanged };
  const close = () => modal.remove();
  const modal = h('div', { class: 'life-modal scrim', onclick: (e: Event) => { if (e.target === modal) close(); } },
    h('div', { class: 'card life-card' },
      h('div', { class: 'life-head' }, h('h2', null, tr('📊 My life')), h('button', { class: 'btn sm ghost', onclick: close }, '✕')),
      tabs,
      body,
    ),
  );
  const TABS: [Tab, string][] = [['attrs', tr('📊 Stats')], ['needs', tr('❤️ Needs')], ['people', tr('👥 People')], ['journal', tr('📓 Journal')], ['money', tr('💰 Money')]];
  function renderTabs() {
    tabs.replaceChildren(...TABS.map(([id, label]) => h('button', { class: `tab ${tab === id ? 'on' : ''}`, onclick: () => { tab = id; renderTabs(); renderBody(); } }, label)));
  }

  function bar(pct: number, color: string, label: string, icon: string, extra = '') {
    const p = Math.max(0, Math.min(100, pct));
    const c = color || (p > 60 ? '#6ee7a8' : p > 30 ? '#ffd84d' : '#ff7a7a');
    return h('div', { class: 'bar' }, h('span', { class: 'bar-label' }, `${icon} ${label}`), h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${p}%;background:${c}` })), h('span', { class: 'bar-val' }, extra || String(Math.round(p))));
  }

  function renderBody() {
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

  renderTabs();
  renderBody();
  document.body.append(modal);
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

