import { tr } from '../i18n';
import { h } from './dom';

const KEY = 'lifesim.hintsSeen';
const SHOW_TIMES = 3;

/** A coach card explaining "which one is me" and how to move. It shows on the first few scenes and can be reopened from the ❓ button. */
export function showControlsHint(mobile: boolean, force = false) {
  const seen = Number(read() ?? 0);
  if (!force && seen >= SHOW_TIMES) return;
  if (!force) write(String(seen + 1));
  document.querySelector('.hint')?.remove();
  const close = () => card.remove();
  const card = h('div', { class: 'hint panel' },
    h('b', null, tr("How to play")),
    h('ul', null,
      h('li', null, h('span', { class: 'hint-you' }, '▼'), tr(" The one with the "), h('b', null, tr("gold arrow and name tag")), tr(" is you.")),
      h('li', null, '👆 ', mobile ? tr("Tap the floor to walk there.") : tr("Click the floor to walk there, or use WASD / arrow keys.")),
      h('li', null, '💬 ', mobile ? tr("Tap") : tr("Click"), tr(" people and objects to see what you can do.")),
      h('li', null, '🎥 ', mobile ? tr("Drag to look around, pinch to zoom, twist with two fingers to rotate.") : tr("Drag to look around, scroll to zoom, Q / E or right-drag to rotate.")),
    ),
    h('button', { class: 'btn primary sm', onclick: () => { write(String(SHOW_TIMES)); close(); } }, tr("Got it")),
  );
  document.body.append(card);
  setTimeout(close, 14000);
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(v: string) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked: the hint just shows every time */
  }
}
