import type { BrainOverview, HealthReport, ModInfo, TranslatedErrorCard } from '../../types';
import { fold } from '../../utils/searchFold';
import { wikiPages } from '../../wiki/wikiPages';
import { consult } from './knowledge';
import { matchTopics, topics } from '../../utils/doctorDictionary';

export function knowledgeGraph(language: string, mods: ModInfo[], report: HealthReport | null | undefined, cards: TranslatedErrorCard[], memory: BrainOverview | null) {
  const pages = wikiPages(language);
  const articles = new Map(pages.map(p => [p.id, p]));
  const edges = new Map<string, Map<string, Set<string>>>();
  const link = (from: string, relation: string, to: string) => {
    const node = edges.get(from) ?? new Map<string, Set<string>>();
    const values = node.get(relation) ?? new Set<string>();
    values.add(to);
    node.set(relation, values);
    edges.set(from, node);
  };
  const neighbors = (node: string, relation: string) => [...(edges.get(node)?.get(relation) ?? [])];
  for (const p of pages) {
    const references = Array.from(p.body.matchAll(/\]\(help:([\w-]+)/g), m => m[1]);
    for (const to of [...p.related, ...references]) {
      if (to !== p.id && articles.has(to)) link('page:' + p.id, 'related', to);
    }
  }
  const codes = new Set<string>();
  const explains = (page: string, list: string[]) => {
    for (const code of list) {
      codes.add(code);
      link('rule:' + code, 'explainedBy', page);
    }
  };
  topics.forEach(({ id, codes }) => explains(id, codes));
  const unique = new Map<string, ModInfo>();
  for (const m of mods) {
    unique.set(m.mod_id, m);
    for (const alias of [m.mod_id, m.name]) link('name:' + fold(alias), 'identifies', m.mod_id);
    if (m.enabled) for (const dep of m.dependencies ?? []) {
      link('mod:' + m.mod_id, 'requires', dep);
      link('mod:' + dep, 'requiredBy', m.mod_id);
    }
  }
  const issues = report && !report.partial && !report.incomplete?.length ? report.issues : [];
  issues.forEach((i, index) => {
    codes.add(i.code);
    link('rule:' + i.code, 'finding', String(index));
    if (i.mod_id) link('mod:' + i.mod_id, 'finding', String(index));
    for (const id of i.related ?? []) if (id && id !== i.mod_id) link('mod:' + id, 'shared', String(index));
  });
  cards.forEach((c, index) => {
    if (c.log) return;
    if (c.code) {
      codes.add(c.code);
      link('rule:' + c.code, 'log', String(index));
    }
    if (!c.mod_name) return;
    const ids = neighbors('name:' + fold(c.mod_name), 'identifies');
    if (ids.length === 1) link('mod:' + ids[0], 'log', String(index));
  });
  const fixes = memory?.fixes ?? [];
  fixes.forEach(({ fix }, index) => {
    link('mod:' + fix.mod_id, 'history', String(index));
    link('rule:' + fix.code, 'history', String(index));
    codes.add(fix.code);
  });
  return (query: string) => {
    const q = fold(query.slice(0, 200));
    const guide = consult(query, language, report);
    const exact = [...codes].filter(c => c.includes('_') && fold(c) === q);
    const ids = unique.has(query.trim()) ? [query.trim()] : neighbors('name:' + q, 'identifies');
    const mod = ids.length === 1 && !exact.length ? unique.get(ids[0]) : undefined;
    const { selected } = matchTopics(q);
    const pagesForTopic = selected.filter(p => p.codes.length > 0).map(p => p.id);
    const seeds = exact.length ? exact : selected.flatMap(p => p.codes);
    const roots = mod ? [] : seeds.map(c => 'rule:' + c);
    if (mod) roots.push('mod:' + mod.mod_id);
    const collect = (relation: string) => [...new Set(roots.flatMap(r => neighbors(r, relation)))].map(Number);
    const findings = collect('finding').map(n => issues[n]);
    const shared = collect('shared').map(n => issues[n]);
    const log = collect('log').map(n => cards[n]);
    const history = collect('history').map(n => fixes[n]).sort((a, b) => b.fix.at - a.fix.at);
    const relatedCodes = [...new Set([...seeds, ...log.map(c => c.code), ...findings.map(i => i.code), ...shared.map(i => i.code), ...history.map(f => f.fix.code)])];
    const direct = [...new Set([...pagesForTopic, ...relatedCodes.flatMap(c => neighbors('rule:' + c, 'explainedBy'))])];
    const primary = direct.length ? direct : guide.sources.map(s => s.id);
    const adjacent = primary.flatMap(p => neighbors('page:' + p, 'related'));
    const reading = [...new Set([...primary, ...adjacent])].flatMap(id => {
      const p = articles.get(id);
      return p ? [guide.sources.find(s => s.id === id) ?? { id, title: p.title, text: '', section: undefined }] : [];
    }).slice(0, 4);
    const relatives = (relation: string) => mod ? neighbors('mod:' + mod.mod_id, relation) : [];
    return {
      sources: reading, mod, requires: relatives('requires'), requiredBy: relatives('requiredBy'),
      evidence: findings.filter(i => (i.state ?? i.class?.state) !== 'handled'), shared: shared.filter(i => (i.state ?? i.class?.state) !== 'handled'), handled: [...findings, ...shared].filter(i => (i.state ?? i.class?.state) === 'handled'),
      log, history, partial: !!report?.partial || !!report?.incomplete?.length,
    };
  };
}
