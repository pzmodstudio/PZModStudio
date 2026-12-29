import { expect, it } from 'vitest';
import { consult } from './knowledge';
import { wikiPage, WIKI_LANGS } from '../../wiki/wikiPages';
import type { HealthReport } from '../../types';

it.each(WIKI_LANGS)('uses local sources in %s', lang => {
  for (const [q,id] of [['ZombieBuddy','java-permissions'],['missing_dependency','load-order'],['Merger','merger'],['WorldEd','field-map'],['Frozen','frozen-workflow']]) {
    const { sources, evidence } = consult(q, lang);
    expect(sources[0].id).toBe(id);
    expect(wikiPage(id, lang)?.lang).toBe(lang);
    expect(sources[0].text.length).toBeGreaterThan(0);
    expect(evidence).toEqual([]);
  }
});
it.each(['make a map','cómo hago un mapa','criar um mapa','créer une carte','Karte erstellen','создать карту','制作地图'])('understands %s', q => {
  expect(consult(q, 'es').sources[0].id).toBe('field-map');
});
it('separates evidence from guidance and never infers a fault', () => {
  const report = { issues: [{code:'zb_excluded',state:'act'}, {code:'zb_excluded',state:'handled'}, {code:'other_issue'}] } as unknown as HealthReport;
  expect(consult('ZombieBuddy','es',report).evidence).toEqual([report.issues[0]]);
  expect(consult('other_issue','es',report).evidence).toEqual([report.issues[2]]);
  expect(consult('ZombieBuddy','es',{...report,partial:true}).evidence).toEqual([]);
  expect(consult('quiero volver a la estable','es',report).sources[0].id).toBe('frozen-workflow');
  expect(consult('zxqvj999zzz','es',report)).toEqual({sources:[], evidence:[]});
});
