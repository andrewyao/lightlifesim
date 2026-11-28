import { describe, expect, it, vi } from 'vitest';
import catalog from './catalog.json';
import { catalogFor, detectLocale, setLocale, tr, type Locale } from './index';

const ZH: Locale[] = ['zh-Hant', 'zh-Hans'];
const keys = Object.keys(catalog);
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n', () => {
  it('picks a locale from the browser language', () => {
    expect(detectLocale(['zh-TW'])).toBe('zh-Hant');
    expect(detectLocale(['zh-HK', 'en'])).toBe('zh-Hant');
    expect(detectLocale(['zh-CN'])).toBe('zh-Hans');
    expect(detectLocale(['zh'])).toBe('zh-Hans');
    expect(detectLocale(['fr-FR', 'en-US'])).toBe('en');
  });

  it('fills placeholders and falls back to English', () => {
    setLocale('en');
    expect(tr('Hey {name}!', { name: 'Maya' })).toBe('Hey Maya!');
    setLocale('zh-Hant');
    expect(tr('A sentence nobody translated')).toBe('A sentence nobody translated');
    setLocale('en');
  });

  for (const loc of ZH) {
    describe(loc, () => {
      const cat = catalogFor(loc);
      it('translates every string in the catalog', () => {
        expect(keys.filter((k) => !cat[k])).toEqual([]);
      });
      it('keeps placeholders identical', () => {
        expect(keys.filter((k) => cat[k] && placeholders(cat[k]).join() !== placeholders(k).join())).toEqual([]);
      });
      it('contains Chinese, not leftover English', () => {
        expect(keys.filter((k) => cat[k] && !/[一-鿿]/.test(cat[k]) && /[A-Za-z]{4,}/.test(k.replace(/\{\w+\}/g, '')))).toEqual([]);
      });
    });
  }

  it('Traditional and Simplified are different translations, not copies', () => {
    const [a, b] = ZH.map(catalogFor);
    const same = keys.filter((k) => a[k] && a[k] === b[k] && /[一-鿿]{6,}/.test(a[k]));
    expect(same.length).toBeLessThan(keys.length * 0.15);
  });
});

describe('event cards render in Chinese', () => {
  it('every event text, choice and outcome is translated under zh-Hant', async () => {
    // Same order as the app: pick the locale, then load the content modules fresh.
    vi.resetModules();
    const i18n = await import('./index');
    i18n.setLocale('zh-Hant');
    const { EVENTS } = await import('../sim/events');
    const { newGame } = await import('../sim/state');
    const leaks: string[] = [];
    const english = (t: string) => /[A-Za-z]{4,}/.test(t.replace(/\b(EQ|GPA|APR|DUI|Maya|Jake|Priya|Marcus|Chloe|Tyler|Sofia|Ethan|Zoe|Noah|Ava|Leo|Coach|Rivera|Alex)\b|401\(k\)/g, ''));
    for (const e of EVENTS) {
      for (const pass of [true, false]) {
        const s = newGame({ name: 'Alex', gender: 'female', look: { skin: '#fff', hair: '#000', hairStyle: 'short', shirt: '#f00', pants: '#00f', build: 1 } }, 7);
        s.player.age = 17;
        s.money = 50000;
        const ctx = { s, r: () => 0.5, check: () => pass, bad: () => !pass, actor: s.npcs[1], actorName: s.npcs[1].name };
        const text = e.text(ctx);
        if (english(text)) leaks.push(`${e.id} text: ${text}`);
        if (english(e.title)) leaks.push(`${e.id} title`);
        for (const c of e.choices) {
          if (english(c.label)) leaks.push(`${e.id} choice: ${c.label}`);
          const o = c.resolve(ctx);
          if (english(o.text)) leaks.push(`${e.id} outcome: ${o.text}`);
        }
      }
    }
    i18n.setLocale('en');
    expect(leaks).toEqual([]);
  });
});
