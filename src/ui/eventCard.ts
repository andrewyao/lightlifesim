import { tr } from '../i18n';
import type { ActiveEvent, Applied } from '../sim/events/engine';
import type { Choice } from '../sim/events/types';
import { LESSON_BY_ID } from '../sim/lessons';
import { $, h } from './dom';

const ATTR_SHORT: Record<string, string> = { physical: tr('Phys'), appearance: tr('App'), intelligence: tr('Int'), eq: tr('EQ') };

/**
 * Show an event card. When impaired, the card fights you: blurry text, drifting/swapping buttons,
 * tempting risky choices grow while safe ones shrink, and a timer picks the risky choice for you.
 */
export function showEvent(ev: ActiveEvent, impairment: number, onChoose: (c: Choice) => void) {
  const overlay = $('#overlay');
  const imp = impairment / 100;
  const blur = imp > 0.25 ? (imp - 0.25) * 3.2 : 0;
  const card = h('div', { class: `card event ${imp > 0.25 ? 'impaired' : ''}`, style: `--blur:${blur.toFixed(2)}px;--imp:${imp.toFixed(2)}` });
  const choicesEl = h('div', { class: 'choices' });
  let done = false;
  const choose = (c: Choice) => {
    if (done) return;
    done = true;
    clearInterval(swapTimer);
    clearInterval(tick);
    onChoose(c);
  };

  const buttons = ev.choices.map((c) => {
    const scale = imp > 0.25 ? (c.tone === 'risky' ? 1 + imp * 0.35 : c.tone === 'safe' ? 1 - imp * 0.3 : 1) : 1;
    const gate = c.gate ? Object.entries(c.gate).map(([k, v]) => `${ATTR_SHORT[k] ?? k} ${v}`).join(' · ') : '';
    return h('button', { class: `choice ${c.tone}`, style: `--s:${scale.toFixed(2)}`, onclick: () => choose(c) }, c.label, gate ? h('span', { class: 'gate' }, `✓ ${gate}`) : '');
  });
  choicesEl.append(...buttons);

  let swapTimer = 0;
  if (imp > 0.4) {
    swapTimer = window.setInterval(() => {
      const kids = [...choicesEl.children];
      const i = Math.floor(Math.random() * kids.length);
      const j = (i + 1) % kids.length;
      if (kids.length > 1) choicesEl.insertBefore(kids[j], kids[i]);
    }, Math.max(700, 2200 - imp * 1500));
  }

  let tick = 0;
  const timerEl = h('div', { class: 'timer' });
  if (imp > 0.3) {
    const total = Math.max(4, 12 - imp * 8);
    let left = total;
    timerEl.append(h('div', { class: 'timer-fill' }));
    tick = window.setInterval(() => {
      left -= 0.1;
      (timerEl.firstChild as HTMLElement).style.width = `${(left / total) * 100}%`;
      if (left <= 0) {
        const risky = ev.choices.find((c) => c.tone === 'risky') ?? ev.choices[0];
        choose(risky);
      }
    }, 100);
  }

  const ctxText = ev.event.text(ev.ctx);
  card.append(
    h('div', { class: 'card-icon' }, ev.event.icon),
    h('h2', null, ev.event.title),
    h('p', { class: 'event-text' }, ctxText),
    imp > 0.3 ? h('p', { class: 'warn' }, tr("🌀 Everything is blurry. It’s hard to think straight…")) : '',
    timerEl,
    choicesEl,
  );
  overlay.replaceChildren(h('div', { class: 'scrim' }, card));
}

export function showOutcome(ap: Applied, onDone: () => void) {
  const o = ap.outcome;
  const lesson = ap.newLesson ? LESSON_BY_ID[ap.newLesson] : o.lesson ? LESSON_BY_ID[o.lesson] : undefined;
  const isNew = !!ap.newLesson;
  const overlay = $('#overlay');
  const card = h('div', { class: `card outcome ${o.tone ?? 'neutral'}` },
    h('p', { class: 'event-text' }, o.text),
    ap.deltas.length ? h('div', { class: 'deltas' }, ...ap.deltas.map((d) => h('span', { class: `delta ${d.bad ? 'neg' : 'pos'}` }, d.text))) : '',
    lesson ? h('div', { class: `lesson-pop ${isNew ? 'new' : ''}` }, h('div', { class: 'lp-head' }, isNew ? tr("📓 New lesson unlocked") : tr("📓 Remember")), h('b', null, `${lesson.icon} ${lesson.title}`), h('p', null, lesson.text)) : '',
    h('button', { class: 'btn primary big', onclick: () => onDone() }, tr("Continue")),
  );
  overlay.replaceChildren(h('div', { class: 'scrim' }, card));
}

let noteTimer = 0;

/**
 * Non-blocking result: the event card is already gone, the game keeps running, and this note fades out
 * by itself (tap to dismiss). New lessons show their title; the full text is in the journal.
 */
export function showOutcomeNote(ap: Applied) {
  const o = ap.outcome;
  const lesson = ap.newLesson ? LESSON_BY_ID[ap.newLesson] : undefined;
  document.querySelector('.outcome-note')?.remove();
  clearTimeout(noteTimer);
  const note = h('button', { class: `outcome-note ${o.tone ?? 'neutral'}`, onclick: () => note.remove() },
    h('p', null, o.text),
    ap.deltas.length ? h('div', { class: 'deltas' }, ...ap.deltas.map((d) => h('span', { class: `delta ${d.bad ? 'neg' : 'pos'}` }, d.text))) : '',
    lesson ? h('div', { class: 'note-lesson' }, tr('📓 New lesson: {title}', { title: `${lesson.icon} ${lesson.title}` })) : '',
  );
  document.body.append(note);
  noteTimer = window.setTimeout(() => note.remove(), lesson ? 7000 : 5000);
}

export function clearOverlay() {
  $('#overlay').replaceChildren();
}
