import { tr } from '../i18n';
import { h } from './dom';

const KEY = 'lifesim.tourDone';

interface Step {
  /** element to spotlight; none means a centered card */
  target?: string;
  title: string;
  text: string;
  /** put the card beside the target instead of above/below it (so it doesn't cover the avatar) */
  beside?: boolean;
}

function steps(mobile: boolean): Step[] {
  return [
    { target: '.you-tag', beside: true, title: tr('This is you'), text: tr('Look for the gold arrow and your name tag. Everyone else is a classmate or a stranger.') },
    { title: tr('Moving around'), text: mobile ? tr('Tap the floor to walk there. Tap people and objects to see what you can do.') : tr('Click the floor to walk there, or use WASD / arrow keys. Click people and objects to see what you can do.') },
    { target: '.goals-btn', title: tr("Today's goals"), text: tr('Your goals for the day, and how many are done. Tap to see them, then tap a goal to go do it. ⭐ marks the things that help.') },
    { target: '.scene-timer', title: tr('Every place has a timer'), text: tr('When it runs out you move on to the next part of the day, so finish this place’s goals first.') },
    { target: '.leave', title: tr('Done early?'), text: tr('Leave to go to the next part of your day.') },
    { target: '.menu-btn', title: tr('Menu'), text: tr('Language, help, free will and saving live here. Have a great first day!') },
  ];
}

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage blocked: the tour may show again */
  }
}

/** Step-by-step coach marks over the live HUD. Runs once (first scene ever) unless `force`. */
export function runTour(mobile: boolean, opts: { force?: boolean; onStart?: () => void; onEnd?: () => void } = {}) {
  if (!opts.force && seen()) return;
  document.querySelector('.tour')?.remove();
  opts.onStart?.();
  const list = steps(mobile);
  let i = 0;
  const ring = h('div', { class: 'tour-ring' });
  const card = h('div', { class: 'tour-card panel' });
  const root = h('div', { class: 'tour' }, ring, card);
  document.body.append(root);

  const end = () => {
    markSeen();
    root.remove();
    removeEventListener('resize', place);
    opts.onEnd?.();
  };

  function place() {
    const st = list[i];
    const el = st.target ? document.querySelector<HTMLElement>(st.target) : null;
    const r = el?.getBoundingClientRect();
    if (r && r.width) {
      ring.hidden = false;
      const pad = 6;
      Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      const cw = Math.min(320, innerWidth - 24);
      if (st.beside && innerWidth >= 700) {
        const right = r.right + 60 + cw < innerWidth;
        Object.assign(card.style, { left: `${right ? r.right + 60 : r.left - 60 - cw}px`, width: `${cw}px`, top: `${r.top - 10}px`, bottom: '', transform: '' });
        return;
      }
      // On phones, or for HUD targets, go below if there's room, else above. The avatar sits under its tag, so leave a gap.
      const gap = st.beside ? 150 : 14;
      const below = r.bottom + gap + 170 < innerHeight;
      const left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), innerWidth - cw - 12);
      Object.assign(card.style, { left: `${left}px`, width: `${cw}px`, top: below ? `${r.bottom + gap}px` : '', bottom: below ? '' : `${innerHeight - r.top + 14}px`, transform: '' });
    } else {
      ring.hidden = true;
      const cw = Math.min(340, innerWidth - 24);
      Object.assign(card.style, { left: `${(innerWidth - cw) / 2}px`, width: `${cw}px`, top: '38%', bottom: '', transform: 'translateY(-50%)' });
    }
  }

  function show() {
    const st = list[i];
    const last = i === list.length - 1;
    card.replaceChildren(
      h('div', { class: 'tour-step' }, `${i + 1} / ${list.length}`),
      h('b', null, st.title),
      h('p', null, st.text),
      h('div', { class: 'tour-btns' },
        h('button', { class: 'btn sm ghost', onclick: end }, tr('Skip')),
        i > 0 ? h('button', { class: 'btn sm', onclick: () => { i--; show(); } }, tr('Back')) : '',
        h('button', { class: 'btn sm primary', onclick: () => { if (last) end(); else { i++; show(); } } }, last ? tr("Let's go!") : tr('Next')),
      ),
    );
    place();
  }

  addEventListener('resize', place);
  show();
}
