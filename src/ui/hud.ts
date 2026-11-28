import { tr } from '../i18n';
import type { DailyGoal, GameState, SceneId } from '../sim/types';
import { $, h } from './dom';

export { ATTR_META } from './lifePanel';

export interface QueueChip {
  icon: string;
  label: string;
  progress: number;
}

export interface HudHandlers {
  leave(): void;
  cancel(i: number): void;
  goal(id: string): void;
  togglePause(): void;
}

export interface HudInfo {
  scene: string;
  sceneId: SceneId | undefined;
  slot: string;
  minutesLeft: number;
  minutesTotal: number;
  queue: QueueChip[];
  paused: boolean;
}

/**
 * One small bar:  Gym · Evening   ⏳ 0:30 left   [⏸]   [Leave]
 *                 Goals: 3/4 completed
 * Tapping the goals line opens big buttons for the goals you can do here.
 */
export function createHud(on: HudHandlers) {
  const root = $('#hud');
  root.hidden = false;
  root.replaceChildren();

  const where = h('span', { class: 'tb-where' });
  const time = h('span', { class: 'tb-time' });
  const fill = h('div', { class: 'tb-fill' });
  const pauseBtn = h('button', { class: 'tb-btn tb-pause', onclick: () => on.togglePause() });
  const leaveBtn = h('button', { class: 'tb-btn tb-leave', onclick: () => on.leave() }, tr('Leave'));
  let goalsOpen = false;
  const goalsLine = h('button', { class: 'tb-goals', 'aria-expanded': 'false', onclick: () => {
    goalsOpen = !goalsOpen;
    goalsLine.setAttribute('aria-expanded', String(goalsOpen));
    goalsList.hidden = !goalsOpen;
  } });
  const goalsList = h('div', { class: 'goal-list big tb-list', hidden: true });
  const bar = h('div', { class: 'topbar panel' },
    h('div', { class: 'tb-row' }, where, time, pauseBtn, leaveBtn),
    h('div', { class: 'tb-track' }, fill),
    goalsLine,
    goalsList,
  );
  const queue = h('div', { class: 'queue' });
  root.append(bar, queue);

  let goalsKey = '';
  let lastDone = -1;

  return {
    root,
    update(s: GameState, info: HudInfo) {
      where.textContent = `${info.scene} · ${info.slot}`;
      const left = Math.max(0, Math.ceil(info.minutesLeft));
      time.textContent = tr('⏳ {time} left', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
      time.classList.toggle('low', left <= 30);
      fill.style.width = `${(100 * Math.max(0, info.minutesLeft)) / info.minutesTotal}%`;
      fill.classList.toggle('low', left <= 30);
      pauseBtn.textContent = info.paused ? '▶' : '⏸';
      pauseBtn.title = info.paused ? tr('Play') : tr('Pause');
      pauseBtn.classList.toggle('paused', info.paused);
      queue.replaceChildren(...info.queue.map((q, i) => h('button', { class: 'qchip', title: tr('{label} (tap to cancel)', { label: q.label }), onclick: () => on.cancel(i), style: `--p:${Math.round(q.progress * 100)}%` }, q.icon)));

      const key = `${info.sceneId}|${s.dailyGoals.map((g) => `${g.progress}${g.done}`).join('|')}`;
      if (key === goalsKey) return;
      goalsKey = key;
      const done = s.dailyGoals.filter((g) => g.done).length;
      const total = s.dailyGoals.length;
      goalsLine.replaceChildren(h('span', null, tr('Goals: {done}/{total} completed', { done, total })), h('span', { class: 'chev' }, '▾'));
      bar.classList.toggle('all-done', total > 0 && done === total);
      if (lastDone >= 0 && done > lastDone) {
        bar.classList.remove('pulse');
        void bar.offsetWidth;
        bar.classList.add('pulse');
      }
      lastDone = done;
      const here = s.dailyGoals.filter((g) => !g.done && (!g.scene || g.scene === info.sceneId || g.kind === 'social'));
      goalsList.replaceChildren(...here.map((g) => goalButton(g, (id) => {
        goalsOpen = false;
        goalsList.hidden = true;
        goalsLine.setAttribute('aria-expanded', 'false');
        on.goal(id);
      })));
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

function goalButton(g: DailyGoal, onGo: (id: string) => void) {
  return h('button', { class: 'goal-big', title: tr('Tap to do this now'), onclick: () => onGo(g.id) },
    h('span', { class: 'gb-icon' }, g.icon),
    h('span', { class: 'gb-text' }, tr(g.text)),
    g.target > 1 ? h('span', { class: 'gb-count' }, `${g.progress}/${g.target}`) : '',
    h('span', { class: 'gb-go' }, tr('Go ▶')),
  );
}
