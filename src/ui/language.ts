import { LOCALES, LOCALE_LABEL, locale, setLocale, tr, type Locale } from '../i18n';
import { h } from './dom';

const NAMES: Record<Locale, string> = { en: 'English', 'zh-Hant': '繁體中文', 'zh-Hans': '简体中文' };

/** Switching reloads the page so every label is rebuilt in the new language; `beforeSwitch` saves the game first. */
function switchTo(l: Locale, beforeSwitch?: () => void) {
  if (l === locale()) return;
  beforeSwitch?.();
  setLocale(l);
  location.reload();
}

/** Segmented EN / 繁 / 简 control for the title screen. */
export function languageSegment(): HTMLElement {
  return h('div', { class: 'seg lang-seg', role: 'group', 'aria-label': tr('Language') },
    ...LOCALES.map((l) => h('button', { class: l === locale() ? 'on' : '', title: NAMES[l], onclick: () => switchTo(l) }, `${l === 'en' ? '🌐 ' : ''}${LOCALE_LABEL[l]}`)),
  );
}

/** Compact EN / 繁 / 简 buttons for the in-game menu; saves the game before switching. */
export function languageButtons(beforeSwitch: () => void): HTMLElement {
  return h('div', { class: 'seg lang-seg-sm' },
    ...LOCALES.map((l) => h('button', { class: l === locale() ? 'on' : '', title: NAMES[l], onclick: () => switchTo(l, beforeSwitch) }, LOCALE_LABEL[l])),
  );
}
