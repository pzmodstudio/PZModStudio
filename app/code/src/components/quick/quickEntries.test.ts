import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { buildIndex, flatHits, searchQuick } from '../../utils/quickSearch';
import { fixedEntries, modEntries } from './quickEntries';
import type { ModInfo } from '../../types';

const LOCALES = import.meta.glob('../../locales/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>;
const locale = (code: string) => Object.entries(LOCALES).find(([p]) => p.endsWith(`/${code}.json`))![1];

/** A t() over one locale file: dotted keys, {{vars}}, defaultValue. */
const tOf = (data: Record<string, unknown>) =>
  ((key: string, opts?: Record<string, unknown>) => {
    const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), data);
    if (typeof v !== 'string') return opts && 'defaultValue' in opts ? opts.defaultValue : key;
    return v.replace(/\{\{(\w+)\}\}/g, (_, n) => String(opts?.[n] ?? ''));
  }) as unknown as TFunction;

const ctx = { simple: false, developer: true, hasProfile: true };

describe('quick search entries', () => {
  it('Spanish finds settings by their words', () => {
    const index = buildIndex(fixedEntries(tOf(locale('es')), ctx));
    const top = (q: string) => flatHits(searchQuick(index, q))[0]?.item.key;
    expect(top('idioma')).toBe('setting:settings.app.language');
    expect(top('tema')).toBe('setting:settings.look.theme');
    expect(top('texto grande')).toBe('setting:settings.look.textSize');
    expect(top('interlineado')).toBe('setting:settings.look.text');
    expect(top('jugar')).toBe('action:play');
    expect(top('revisar de nuevo')).toBe('action:recheck');
    expect(top('configuracion')).toBe('module:SETTINGS');
  });

  it('every language names every entry (no raw keys)', () => {
    for (const code of ['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN']) {
      const raw = fixedEntries(tOf(locale(code)), ctx).filter((e) => /^[a-z]+(\.[a-zA-Z]+)+$/.test(e.label) || (e.sub && /^[a-z]+(\.[a-zA-Z]+)+$/.test(e.sub)));
      expect(raw.map((e) => `${code} ${e.key}`)).toEqual([]);
    }
  });

  it('Simple leaves out what only Complete shows; no profile, no profile screens', () => {
    const simple = fixedEntries(tOf(locale('en')), { simple: true, developer: false, hasProfile: false }).map((e) => e.key);
    expect(simple).not.toContain('setting:settings.tab.advanced');
    expect(simple).not.toContain('module:MOD_LIST');
    expect(simple).not.toContain('module:DEVELOPER');
    expect(simple).toContain('module:PROFILES');
    expect(simple).toContain('action:play');
  });

  it('stays quick with 600 mods', () => {
    const mods = Array.from({ length: 600 }, (_, i) => ({ mod_id: `Mod${i}`, name: `Survivor Gear ${i} Pack`, workshop_id: String(2000000 + i), author: `Author ${i % 37}`, enabled: i % 2 === 0, dependencies: [], load_order_index: i }) as ModInfo);
    const index = buildIndex([...fixedEntries(tOf(locale('en')), ctx), ...modEntries(mods)]);
    const start = performance.now();
    const typed = 'survivr gear 42 pak';
    for (let n = 1; n <= typed.length; n++) searchQuick(index, typed.slice(0, n));
    const perKey = (performance.now() - start) / typed.length;
    expect(perKey).toBeLessThan(25);
    expect(flatHits(searchQuick(index, 'Mod42'))[0].item.key).toBe('mod:Mod42');
    expect(flatHits(searchQuick(index, '2000042'))[0].item.key).toBe('mod:Mod42');
  });
});

describe('quick search finds Dev', () => {
  it('"developer", "dev" and "desarrollador" land on the Dev switch, in both views', () => {
    for (const [code, words] of [['en', ['developer', 'dev']], ['es', ['desarrollador', 'dev', 'developer']]] as const) {
      for (const simple of [false, true]) {
        const index = buildIndex(fixedEntries(tOf(locale(code)), { simple, developer: false, hasProfile: true }));
        for (const w of words) {
          const hits = flatHits(searchQuick(index, w)).map((h) => h.item);
          const dev = hits.find((e) => e.key === 'action:dev');
          expect(dev, `${code} ${w} simple=${simple}`).toBeTruthy();
          expect(dev!.target).toEqual({ t: 'run', id: 'dev' });
        }
      }
    }
  });

  it('no longer offers the old Settings row', () => {
    const keys = fixedEntries(tOf(locale('en')), ctx).map((e) => e.key);
    expect(keys).not.toContain('setting:settings.advanced.developer');
    expect(keys).toContain('action:dev');
  });
});
