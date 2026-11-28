import { describe, expect, it } from 'vitest';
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
        expect(keys.filter((k) => cat[k] && !/[一-鿿]/.test(cat[k]) && /[A-Za-z]{4,}/.test(k))).toEqual([]);
      });
    });
  }

  it('Traditional and Simplified are different translations, not copies', () => {
    const [a, b] = ZH.map(catalogFor);
    const same = keys.filter((k) => a[k] && a[k] === b[k] && /[一-鿿]{6,}/.test(a[k]));
    expect(same.length).toBeLessThan(keys.length * 0.15);
  });
});
