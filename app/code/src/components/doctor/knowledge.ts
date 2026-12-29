import { fold } from '../../utils/searchFold';
import { meaningful } from '../../utils/searchWords';
import { wikiPages, wikiPage, langOf, type WikiPage } from '../../wiki/wikiPages';
import { searchWiki } from '../../wiki/wikiSearch';
import { readLearn } from '../../wiki/wikiLearn';
import type { HealthReport } from '../../types';
import { matchTopics, topics } from '../../utils/doctorDictionary';

const pagesByLanguage = new Map<string, WikiPage[]>();
function passage(page: WikiPage, q: string, section?: number) {
  const tokens = meaningful(q.split(' ')).filter(w => w.length > 2);
  let at = -1;
  let best = -1;
  let result = { text: '', section: undefined as number | undefined };
  for (const line of page.body.replace(/\r/g, '').replace(/^[ \t]*```[\s\S]*?^[ \t]*```.*$/gm, '').split('\n')) {
    if (/^#{2,3}\s/.test(line)) at++;
    if (/^\s*(?:#|!|\||<|>)/.test(line)) continue;
    const text = line.replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '').trim();
    if (text.length < (/[\u3400-\u9fff]/.test(text) ? 10 : 24) || /^Project Zomboid [0-9]/.test(text) || line.includes('](show:') && text.includes(' · ')) continue;
    const plain = fold(text);
    const score = tokens.filter(w => plain.includes(w)).length + (at === section ? 2 : 0);
    if (score > best) {
      best = score;
      result = { text: text.length > 360 ? text.slice(0, 357).replace(/\s+\S*$/, '') + '…' : text, section: at < 0 ? undefined : at };
    }
  }
  return result;
}

export function describeTopic(id: string, language: string) {
  const page = wikiPage(id, language);
  if (!page) return;
  const concept = topics.find(t => t.id === id);
  return {
    id, title: page.title, meaning: passage(page, '').text,
    aliases: [...new Set([...page.aliases, ...(concept?.terms ?? [])])],
    destination: concept?.destination, codes: concept?.codes ?? [],
  };
}

export function consult(query: string, language: string, report?: HealthReport | null) {
  const lang = langOf(language);
  const q = fold(query.trim().slice(0, 200));
  const pages = pagesByLanguage.get(lang) ?? wikiPages(lang);
  pagesByLanguage.set(lang, pages);
  const { exact, selected } = matchTopics(q);
  const hits = searchWiki(pages, [], query.trim().slice(0, 200), lang, readLearn());
  const ids = hits.slice(0, 3).map(h => h.key);
  const sources = ids.flatMap(id => {
    const page = pages.find(p => p.id === id);
    if (!page) return [];
    return [{ id, title: page.title, ...passage(page, q, hits.find(h => h.key === id)?.section) }];
  });
  const codes = selected.flatMap(p => p.codes).filter(c => !exact.length || fold(c) === q);
  const direct = report?.issues.filter(i => i.code.includes('_') && fold(i.code) === q) ?? [];
  if (direct.length) codes.splice(0, codes.length, ...direct.map(i => i.code));
  const evidence = report && !report.partial && !report.incomplete?.length
    ? report.issues.filter(i => codes.includes(i.code) && (i.state ?? i.class?.state) !== 'handled')
    : [];
  return { sources, evidence };
}
