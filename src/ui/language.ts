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

/** 🌐 chip for the in-game HUD that opens a small language menu. */
export function languageChip(beforeSwitch: () => void): HTMLElement {
  const menu = h('div', { class: 'lang-menu panel', hidden: true },
    ...LOCALES.map((l) => h('button', { class: `lang-opt ${l === locale() ? 'on' : ''}`, onclick: () => switchTo(l, beforeSwitch) }, NAMES[l])),
  );
  const chip = h('button', { class: 'chip', title: tr('Language'), onclick: () => (menu.hidden = !menu.hidden) }, '🌐', h('span', { class: 'lang-code' }, ` ${LOCALE_LABEL[locale()]}`));
  return h('div', { class: 'lang-wrap' }, chip, menu);
}
