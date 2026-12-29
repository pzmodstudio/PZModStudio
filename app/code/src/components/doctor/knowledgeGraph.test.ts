import { expect, it } from 'vitest';
import { knowledgeGraph } from './knowledgeGraph';
import type { BrainOverview, HealthReport, ModInfo, TranslatedErrorCard } from '../../types';
import { wikiPage, WIKI_LANGS } from '../../wiki/wikiPages';

const mods = [
  { name: 'Fishing', mod_id: 'Fish', enabled: true, dependencies: ['Base'] },
  { name: 'Library', mod_id: 'Base', enabled: true, dependencies: [] },
  { name: 'Off', mod_id: 'Other', enabled: false, dependencies: ['Base'] },
] as ModInfo[];
const report = { issues: [
  { code: 'java_link_broken', mod_id: 'Fish', state: 'act' },
  { code: 'compatible_copy', mod_id: 'Fish', state: 'handled' },
  { code: 'java_patch_overlap', related: ['Fish','Base'], state: 'info' },
] } as unknown as HealthReport;
const cards = [
  { mod_name: 'Fishing', code: 'java_mod_error' },
  { mod_name: 'Fishing', code: 'java_mod_error', log: 'server' },
  { mod_name: null, code: 'java_mod_error' },
] as unknown as TranslatedErrorCard[];
const memory = { fixes: [{ fix: { mod_id:'Fish', code: 'workshop_copy_stale', at: 123 } }] } as unknown as BrainOverview;

it.each(WIKI_LANGS)('connects only supported evidence in %s', lang => {
  const ask = knowledgeGraph(lang, mods, report, cards, memory);
  const fish = ask('Fish');
  expect(fish.requires).toEqual(['Base']);
  expect(ask('Base').requiredBy).toEqual(['Fish']);
  expect(ask('Base').log).toEqual([]);
  expect(fish.evidence).toEqual([report.issues[0]]);
  expect(fish.handled).toEqual([report.issues[1]]);
  expect(fish.shared).toEqual([report.issues[2]]);
  expect(fish.log).toEqual([cards[0]]);
  expect(ask('java_mod_error').log).toEqual([cards[0], cards[2]]);
  expect(ask('workshop_copy_stale').history).toHaveLength(1);
  expect(ask('workshop_copy_stale').evidence).toEqual([]);
  expect(fish.sources.length).toBeGreaterThan(1);
  for (const s of fish.sources) expect(wikiPage(s.id, lang)?.lang).toBe(lang);
});

it('does not assign an ambiguous log label or use an incomplete check', () => {
  const ask = knowledgeGraph('es', [...mods, { ...mods[0], mod_id: 'Fish2' }], { ...report, partial: true }, cards, null);
  expect(ask('Fishing').mod).toBeUndefined();
  expect(ask('Fish').log).toEqual([]);
  expect(ask('Fish').evidence).toEqual([]);
  expect(ask('Fish').shared).toEqual([]);
  expect(ask('random9999999').sources).toEqual([]);
});
