import zhHantUi from './locales/zh-Hant/ui.json';
import zhHantContent from './locales/zh-Hant/content.json';
import zhHantEvents from './locales/zh-Hant/events.json';
import zhHantLessons from './locales/zh-Hant/lessons.json';
import zhHansUi from './locales/zh-Hans/ui.json';
import zhHansContent from './locales/zh-Hans/content.json';
import zhHansEvents from './locales/zh-Hans/events.json';
import zhHansLessons from './locales/zh-Hans/lessons.json';

export const LOCALES = ['en', 'zh-Hant', 'zh-Hans'] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABEL: Record<Locale, string> = { en: 'EN', 'zh-Hant': '繁', 'zh-Hans': '简' };

type Catalog = Record<string, string>;

const CATALOGS: Record<Locale, Catalog> = {
  en: {},
  'zh-Hant': { ...zhHantUi, ...zhHantContent, ...zhHantEvents, ...zhHantLessons },
  'zh-Hans': { ...zhHansUi, ...zhHansContent, ...zhHansEvents, ...zhHansLessons },
};

const KEY = 'lifesim.locale';

export function detectLocale(langs: readonly string[]): Locale {
  for (const l of langs) {
    const x = l.toLowerCase();
    if (x.startsWith('zh')) return /-(tw|hk|mo|hant)/.test(x) ? 'zh-Hant' : 'zh-Hans';
    if (x.startsWith('en')) return 'en';
  }
  return 'en';
}

function initial(): Locale {
  try {
    const saved = localStorage.getItem(KEY) as Locale | null;
    if (saved && (LOCALES as readonly string[]).includes(saved)) return saved;
    return detectLocale(navigator.languages ?? [navigator.language]);
  } catch {
    return 'en';
  }
}

let current: Locale = typeof window === 'undefined' ? 'en' : initial();

export function locale(): Locale {
  return current;
}

/** Changes the active language; persists it when storage is available. */
export function setLocale(l: Locale) {
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* tests and private mode */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

/**
 * Translate. The English source text is the key, so content code stays readable and a missing
 * translation falls back to English. `{name}`-style placeholders are filled from `params`.
 */
export function tr(source: string, params?: Record<string, string | number>): string {
  const text = CATALOGS[current][source] || source;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/**
 * Mark English text for translation without translating it yet. Use it for text that is saved in
 * the game state and must follow a later language switch; call tr() on it when displaying.
 */
export const msg = (english: string): string => english;

export function catalogFor(l: Locale): Catalog {
  return CATALOGS[l];
}
