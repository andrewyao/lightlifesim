import { tr } from '../i18n';
import { sceneLabel } from '../i18n/labels';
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
}

/**
 * The scene screen shows only what you act on: time left here, today's goals as big buttons, and Leave.
 * Stats, money and settings live in "My life" on the day planner.
 */
export function createHud(on: HudHandlers) {
  const root = $('#hud');
  root.hidden = false;
  root.replaceChildren();

  const where = h('div', { class: 'where' });
  const timerText = h('b', { class: 'timer-text' });
  const timerPart = h('span', { class: 'timer-part' });
  const timerFill = h('div', { class: 'scene-timer-fill' });
  const timer = h('div', { class: 'scene-timer' }, h('div', { class: 'timer-row' }, timerText, timerPart), h('div', { class: 'scene-timer-track' }, timerFill));
  const goalsHead = h('div', { class: 'goals-head' });
  const goalsList = h('div', { class: 'goal-list big' });
  const later = h('div', { class: 'goals-later' });
  const panel = h('div', { class: 'scene-panel panel' }, where, timer, goalsHead, goalsList, later);
  const queue = h('div', { class: 'queue' });
  const leaveBtn = h('button', { class: 'leave', onclick: () => on.leave() }, tr('Leave ➜'));
  root.append(h('div', { class: 'topleft-col' }, panel), queue, h('div', { class: 'topright' }, leaveBtn));

  let goalsKey = '';
  let lastDone = -1;

  return {
    root,
    update(s: GameState, info: HudInfo) {
      where.replaceChildren(h('b', null, info.scene), h('span', { class: 'pill' }, info.slot));
      const left = Math.max(0, Math.ceil(info.minutesLeft));
      timerText.textContent = tr('⏳ {time} left here', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
      timerPart.textContent = tr('Part {n} of {total}', { n: info.part, total: info.parts });
      timerFill.style.width = `${(100 * Math.max(0, info.minutesLeft)) / info.minutesTotal}%`;
      timer.classList.toggle('low', left <= 30);
      queue.replaceChildren(...info.queue.map((q, i) => h('button', { class: 'qchip', title: tr('{label} (tap to cancel)', { label: q.label }), onclick: () => on.cancel(i), style: `--p:${Math.round(q.progress * 100)}%` }, q.icon)));

      const key = `${info.sceneId}|${s.dailyGoals.map((g) => `${g.progress}${g.done}`).join('|')}`;
      if (key === goalsKey) return;
      goalsKey = key;
      const done = s.dailyGoals.filter((g) => g.done).length;
      const total = s.dailyGoals.length;
      const remaining = total - done;
      goalsHead.textContent = remaining ? tr('🎯 {n} of {total} goals left today', { n: remaining, total }) : tr('🎉 All {total} goals done today!', { total });
      panel.classList.toggle('all-done', total > 0 && remaining === 0);
      if (lastDone >= 0 && done > lastDone) {
        panel.classList.remove('pulse');
        void panel.offsetWidth;
        panel.classList.add('pulse');
      }
      lastDone = done;
      // Big buttons for goals you can do here; goals for later places are a one-line reminder.
      const here = s.dailyGoals.filter((g) => !g.done && (!g.scene || g.scene === info.sceneId || g.kind === 'social'));
      const elsewhere = s.dailyGoals.filter((g) => !g.done && !here.includes(g));
      goalsList.replaceChildren(...here.map((g) => goalButton(g, on.goal)));
      later.textContent = elsewhere.length ? tr('Later: {list}', { list: elsewhere.map((g) => `${g.icon} ${g.scene ? sceneLabel(g.scene) : ''}`.trim()).join(' · ') }) : '';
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
