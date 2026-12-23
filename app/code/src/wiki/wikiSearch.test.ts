import { describe, expect, it } from 'vitest';
import { groupWikiHits, searchWiki } from './wikiSearch';
import { wikiPages } from './wikiPages';
import { learnHelped, learnOpen, learnSearch, readLearn } from './wikiLearn';

const memory = () => {
  const kept: Record<string, string> = {};
  return { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) };
};
const es = wikiPages('es');
const en = wikiPages('en');
const settingsEs = [
  { id: 'settings.look.textSize', label: 'Tamaño del texto', where: 'Ajustes › Apariencia', terms: [] },
  { id: 'settings.app.language', label: 'Idioma', where: 'Ajustes › App', terms: [] },
];

describe('the wiki search', () => {
  it('puts the setting first, then the page, for "letra grande"', () => {
    const groups = groupWikiHits(searchWiki(es, settingsEs, 'letra grande', 'es'));
    expect(groups[0].group).toBe('settings');
    expect(groups[0].hits[0].key).toBe('settings.look.textSize');
    expect(groups[1].group).toBe('studio');
    expect(groups[1].hits[0].key).toBe('look');
  });

  it('matches word starts and ignores accents', () => {
    expect(searchWiki(es, [], 'agrand', 'es')[0].key).toBe('look');
    expect(searchWiki(es, [], 'configuracion', 'es')[0].key).toBe('settings');
    expect(searchWiki(en, [], 'mods.txt', 'en')[0].key).toBe('save-mod-list');
  });

  it('groups by Settings, Studio, Game, Modding', () => {
    const order = ['settings', 'studio', 'game', 'modding'];
    const groups = groupWikiHits(searchWiki(en, [{ id: 'x.mod', label: 'Mod folder', where: '', terms: [] }], 'mod', 'en'));
    const seen = groups.map((g) => g.group);
    expect(seen).toEqual(order.filter((g) => seen.includes(g as never)));
    expect(seen).toContain('modding');
  });

  it('finds nothing for nonsense', () => {
    expect(searchWiki(en, [], 'qwxzzv', 'en')).toEqual([]);
  });
});

describe('what the wiki learns on this PC', () => {
  it('learns the page opened after a search that found nothing', () => {
    const store = memory();
    learnSearch('zomboid wont start', 0, 1000, store);
    learnOpen('monitor', 2000, store);
    const learn = readLearn(store);
    expect(learn.misses['zomboid wont start']).toBe(1);
    expect(learn.learned['zomboid wont start']).toBe('monitor');
    expect(searchWiki(en, [], 'zomboid wont start', 'en', learn)[0].key).toBe('monitor');
  });

  it('does not learn from an open long after the miss', () => {
    const store = memory();
    learnSearch('blorp', 0, 1000, store);
    learnOpen('monitor', 1000 + 10 * 60_000, store);
    expect(readLearn(store).learned.blorp).toBeUndefined();
  });

  it('lifts a page that helped', () => {
    const store = memory();
    for (let i = 0; i < 5; i++) learnHelped('backups', true, store);
    const plain = searchWiki(en, [], 'backup', 'en').find((h) => h.key === 'backups')!.score;
    const lifted = searchWiki(en, [], 'backup', 'en', readLearn(store)).find((h) => h.key === 'backups')!.score;
    expect(lifted).toBeGreaterThan(plain);
  });
});

it('finds the workshop and survival exercises', () => {
  for (const [term, id] of [['craftRecipe', 'field-recipe'], ['primer día', 'first-day'], ['generador', 'game-utility'], ['DeskGeneric', 'field-loot'], ['partida perdida', 'recover-world']]) {
    expect(searchWiki(es, [], term, 'es').slice(0, 3).map(hit => hit.key), term).toContain(id);
  }
});
