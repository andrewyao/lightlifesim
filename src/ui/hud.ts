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
  resume(): void;
}

export interface HudInfo {
  scene: string;
  sceneId: SceneId | undefined;
  slot: string;
  minutesLeft: number;
  minutesTotal: number;
  part: number;
  parts: number;
  queue: QueueChip[];
  /** paused by the player (space bar); shows a banner that resumes on tap */
  paused: boolean;
}

/**
 * The scene screen shows only what you act on: time left here, today's goals as big buttons, and Leave.
 * Stats, money and settings live in "My life" on the day planner.
 */
export function createHud(on: HudHandlers) {
  const root = $('#hud');
  root.hidden = false;
  root.replaceChildren();

  const timerText = h('b', { class: 'timer-text' });
  const timerFill = h('div', { class: 'scene-timer-fill' });
  const timer = h('div', { class: 'scene-timer' }, timerText, h('div', { class: 'scene-timer-track' }, timerFill));
  const goalsHead = h('div', { class: 'goals-head' });
  const goalsList = h('div', { class: 'goal-list big' });
  const panel = h('div', { class: 'scene-panel panel' }, timer, goalsHead, goalsList);
  const queue = h('div', { class: 'queue' });
  const leaveBtn = h('button', { class: 'leave leave-bottom', onclick: () => on.leave() }, tr('Leave ➜'));
  const pausedBanner = h('button', { class: 'paused-banner', hidden: true, onclick: () => on.resume() }, tr('⏸ Paused, tap to continue'));
  root.append(h('div', { class: 'topleft-col' }, panel), queue, leaveBtn, pausedBanner);

  let goalsKey = '';
  let lastDone = -1;

  return {
    root,
    update(s: GameState, info: HudInfo) {
      pausedBanner.hidden = !info.paused;
      const left = Math.max(0, Math.ceil(info.minutesLeft));
      timerText.textContent = `⏳ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      timerFill.style.width = `${(100 * Math.max(0, info.minutesLeft)) / info.minutesTotal}%`;
      timer.classList.toggle('low', left <= 30);
      queue.replaceChildren(...info.queue.map((q, i) => h('button', { class: 'qchip', title: tr('{label} (tap to cancel)', { label: q.label }), onclick: () => on.cancel(i), style: `--p:${Math.round(q.progress * 100)}%` }, q.icon)));

      const key = `${info.sceneId}|${s.dailyGoals.map((g) => `${g.progress}${g.done}`).join('|')}`;
      if (key === goalsKey) return;
      goalsKey = key;
      const done = s.dailyGoals.filter((g) => g.done).length;
      const total = s.dailyGoals.length;
      const remaining = total - done;
      goalsHead.textContent = remaining ? tr('🎯 {n} goals left', { n: remaining }) : tr('🎉 All goals done!');
      panel.classList.toggle('all-done', total > 0 && remaining === 0);
      if (lastDone >= 0 && done > lastDone) {
        panel.classList.remove('pulse');
        void panel.offsetWidth;
        panel.classList.add('pulse');
      }
      lastDone = done;
      // Big buttons only for goals you can do here.
      const here = s.dailyGoals.filter((g) => !g.done && (!g.scene || g.scene === info.sceneId || g.kind === 'social'));
      goalsList.replaceChildren(...here.map((g) => goalButton(g, on.goal)));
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
