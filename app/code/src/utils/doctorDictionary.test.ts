import { expect, it } from 'vitest';
import { consult, describeTopic } from '../components/doctor/knowledge';
import { knowledgeGraph } from '../components/doctor/knowledgeGraph';
import { WIKI_LANGS, wikiPages } from '../wiki/wikiPages';
import { searchWiki } from '../wiki/wikiSearch';
import { learnOpen, learnSearch, readLearn } from '../wiki/wikiLearn';
import { topics } from './doctorDictionary';
import { buildIndex, flatHits, searchQuick } from './quickSearch';
import type { HealthReport } from '../types';

const examples = [
  ['en', 'black screen'], ['es', 'pantalla negra'], ['pt-BR', 'tela preta'], ['fr', 'écran noir'],
  ['de', 'schwarzer Bildschirm'], ['ru', 'чёрный экран'], ['zh-CN', '游戏黑屏'],
];

it.each(examples)('routes symptoms in %s to one guide across three entry points', (lang, q) => {
  const pages = wikiPages(lang);
  const index = buildIndex(pages.map(p => ({ kind: 'help' as const, key: 'help:' + p.id, label: p.title, target: p.id, terms: p.aliases })));
  expect(searchWiki(pages, [], q, lang)[0].key).toBe('health-game');
  expect(consult(q, lang).sources[0].id).toBe('health-game');
  expect(flatHits(searchQuick(index, q, { lang }))[0].item.target).toBe('health-game');
});

it.each(WIKI_LANGS)('has an explanation for every topic in %s', lang => {
  for (const { id, destination } of topics) {
    const page = describeTopic(id, lang);
    expect(page?.meaning, id).toBeTruthy();
    expect(page?.destination).toBe(destination);
    expect(page?.title).toBeTruthy();
  }
});

it('does not equate a symptom with all findings on the same page', () => {
  const report = { issues: [{ code: 'java_mod_error', state: 'act' }] } as unknown as HealthReport;
  const ask = knowledgeGraph('es', [], report, [], null);
  expect(ask('se me cae').sources[0].id).toBe('monitor');
  expect(ask('se me cae').evidence).toEqual([]);
  expect(ask('java_mod_error').evidence).toEqual(report.issues);
});

it('uses learned setting terms in both searches without creating diagnostic evidence', () => {
  let value = '';
  const store = { getItem: () => value || null, setItem: (_: string, s: string) => { value = s; } };
  learnSearch('mi tipografía', 0, 100, store);
  const id = 'settings.look.textSize';
  learnOpen('setting:' + id, 200, store);
  const learn = readLearn(store);
  const index = buildIndex([{ kind: 'setting', key: 'setting:' + id, label: 'Size', target: id }]);
  expect(flatHits(searchQuick(index, 'mi tipografia', { learn }))[0].item.target).toBe(id);
  expect(searchWiki([], [{ id, label: 'Size', where: '', terms: [] }], 'mi tipografia', 'es', learn)[0].key).toBe(id);
  expect(searchWiki([], [], 'mi tipografia', 'es', learn)).toEqual([]);
});
