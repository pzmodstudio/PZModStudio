import { describe, expect, it } from 'vitest';
import { QsEntry, buildIndex, editDistance, emptyGroups, flatHits, fold, nextGroupStart, parseRecent, pushRecent, searchQuick } from './quickSearch';
import { ctrlFAction, zoneOf } from './quickSearchKeys';

const e = (kind: QsEntry['kind'], id: string, label: string, terms: string[] = []): QsEntry<string> => ({ key: `${kind}:${id}`, kind, label, terms, target: id });

const index = buildIndex([
  e('setting', 'lang', 'Idioma', ['language']),
  e('setting', 'theme', 'Tema', ['apariencia', 'colores']),
  e('setting', 'text', 'Texto', ['texto grande', 'letra', 'tamaño']),
  e('module', 'SETTINGS', 'Configuración'),
  e('module', 'HEALTH', 'Diagnóstico'),
  e('action', 'play', 'Jugar'),
  e('action', 'recheck', 'Revisar de nuevo'),
  e('mod', 'Brita', 'Brita’s Weapon Pack', ['Brita', '2200148440', 'Brita']),
  e('mod', 'BetterSorting', 'Better Sorting', ['BetterSorting', '2313387159', 'blindcoder']),
  e('mod', 'tsarslib', 'TsarLib', ['tsarslib', '2392709985']),
  e('profile', 'p1', 'Survival run'),
  e('help', 'mod-list', 'Lista de mods'),
]);
const top = (q: string) => flatHits(searchQuick(index, q))[0]?.item.key;

describe('fold', () => {
  it('drops accents, case and punctuation', () => {
    expect(fold('Configuración')).toBe('configuracion');
    expect(fold('Brita’s  Weapon-Pack')).toBe('brita s weapon pack');
    expect(fold('Диагностика')).toBe('диагностика');
    expect(fold('语言')).toBe('语言');
  });
});

describe('matching', () => {
  it('is tolerant of accents both ways', () => {
    expect(top('configuracion')).toBe('module:SETTINGS');
    expect(top('diagnóstico')).toBe('module:HEALTH');
    expect(top('tamano')).toBe('setting:text');
  });

  it('finds keywords and ids', () => {
    expect(top('texto grande')).toBe('setting:text');
    expect(top('2313387159')).toBe('mod:BetterSorting');
    expect(top('blindcoder')).toBe('mod:BetterSorting');
    expect(top('language')).toBe('setting:lang');
  });

  it('forgives a typo', () => {
    expect(top('idoima')).toBe('setting:lang');
    expect(top('configuarcion')).toBe('module:SETTINGS');
    expect(top('britta')).toBe('mod:Brita');
  });

  it('prefers the label start over the middle', () => {
    const hits = flatHits(searchQuick(index, 'te'));
    expect(hits[0].item.key).toBe('setting:theme');
  });

  it('matches several words in any order', () => {
    expect(top('sorting better')).toBe('mod:BetterSorting');
    expect(top('de nuevo revisar')).toBe('action:recheck');
  });

  it('letters in order count only close together or as initials', () => {
    expect(top('rdn')).toBe('action:recheck');
    const loose = buildIndex([e('setting', 'u', 'Carpeta Zomboid del usuario (datos y mods locales)'), e('help', 's', 'Suscribirte a lo que necesita un mod')]);
    expect(searchQuick(loose, 'brita')).toEqual([]);
  });

  it('gives nothing for nonsense', () => {
    expect(searchQuick(index, 'zzqqxx')).toEqual([]);
  });

  it('a short typo is not a typo', () => {
    expect(editDistance('tem', 'tea')).toBe(1);
    expect(top('xyz')).toBeUndefined();
  });
});

describe('grouping', () => {
  it('groups by kind, best group first, capped', () => {
    const big = buildIndex(Array.from({ length: 600 }, (_, i) => e('mod', `M${i}`, `Gun mod ${i}`)).concat([e('module', 'MAPS', 'Gun range')]));
    const groups = searchQuick(big, 'gun', { perGroup: 5 });
    expect(groups.map((g) => g.kind).sort()).toEqual(['mod', 'module']);
    expect(groups.find((g) => g.kind === 'mod')!.hits).toHaveLength(5);
  });

  it('a recent pick rises within its group', () => {
    const plain = flatHits(searchQuick(index, 'b')).filter((h) => h.item.kind === 'mod').map((h) => h.item.key);
    const lifted = flatHits(searchQuick(index, 'b', { recent: [plain[plain.length - 1]] })).filter((h) => h.item.kind === 'mod');
    expect(lifted[0].item.key).toBe(plain[plain.length - 1]);
  });

  it('Tab walks group starts and wraps; Shift+Tab goes back', () => {
    const groups = [{ kind: 'mod' as const, hits: [1, 2, 3] }, { kind: 'save' as const, hits: [4] }, { kind: 'help' as const, hits: [5, 6] }].map((g) => ({
      kind: g.kind,
      hits: g.hits.map(() => ({ item: index[0], score: 1 })),
    }));
    expect(nextGroupStart(groups, 0)).toBe(3);
    expect(nextGroupStart(groups, 3)).toBe(4);
    expect(nextGroupStart(groups, 5)).toBe(0);
    expect(nextGroupStart(groups, 1, true)).toBe(0);
    expect(nextGroupStart(groups, 0, true)).toBe(4);
  });
});

describe('recent', () => {
  it('empty box shows recent picks first, then starters not already there', () => {
    const groups = emptyGroups(index, ['mod:Brita', 'gone:x'], ['action:play', 'mod:Brita', 'action:recheck']);
    expect(groups[0].kind).toBe('recent');
    expect(groups[0].hits.map((h) => h.item.key)).toEqual(['mod:Brita']);
    expect(groups[1].kind).toBe('suggested');
    expect(groups[1].hits.map((h) => h.item.key)).toEqual(['action:play', 'action:recheck']);
  });

  it('keeps newest first, once, capped', () => {
    let list: string[] = [];
    for (let i = 0; i < 20; i++) list = pushRecent(list, `k${i}`);
    list = pushRecent(list, 'k15');
    expect(list[0]).toBe('k15');
    expect(list).toHaveLength(12);
    expect(new Set(list).size).toBe(12);
    expect(parseRecent('nope')).toEqual([]);
    expect(parseRecent(JSON.stringify(['a', 1, 'b']))).toEqual(['a', 'b']);
  });
});

describe('Ctrl+F routing', () => {
  const key = (over: Partial<KeyboardEvent> = {}) => ({ key: 'f', code: 'KeyF', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...over });
  const el = (match: string | null) => ({ closest: (s: string) => (match && s.includes(match) ? {} : null) });

  it('opens the quick search anywhere in the app', () => {
    expect(ctrlFAction(key(), zoneOf(el(null)))).toBe('open');
    expect(ctrlFAction(key({ key: 'F' }), zoneOf(null))).toBe('open');
  });

  it('leaves it to a code editor', () => {
    expect(zoneOf(el('.monaco-editor'))).toBe('editor');
    expect(ctrlFAction(key(), 'editor')).toBe('leave');
  });

  it('gives it to a zone with its own search (the Monitor log)', () => {
    expect(zoneOf(el('[data-own-find]'))).toBe('own');
    expect(ctrlFAction(key(), 'own')).toBe('own');
  });

  it('is not Ctrl+Shift+F, AltGr+F or a plain F', () => {
    expect(ctrlFAction(key({ shiftKey: true }), 'app')).toBe('none');
    expect(ctrlFAction(key({ altKey: true }), 'app')).toBe('none');
    expect(ctrlFAction(key({ ctrlKey: false }), 'app')).toBe('none');
    expect(ctrlFAction(key({ key: 'g', code: 'KeyG' }), 'app')).toBe('none');
  });
});
