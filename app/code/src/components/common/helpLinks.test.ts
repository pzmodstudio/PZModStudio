import { WIDGETS, hubCardTarget } from '../hub/hubWidgets';
import { describe, expect, it } from 'vitest';

const DOCS = import.meta.glob('../../../../../docs/app/*/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const CODE = import.meta.glob('../../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Every id a `data-help` marker can take: a literal, or the strings of the expression it is set to. */
const markedIds = (): Set<string> => {
  const ids = new Set<string>();
  for (const src of Object.values(CODE)) {
    for (const m of src.matchAll(/data-help="([^"]+)"/g)) ids.add(m[1]);
    for (const m of src.matchAll(/data-help=\{/g)) {
      let depth = 0;
      let end = m.index! + m[0].length - 1;
      for (; end < src.length; end++) {
        if (src[end] === '{') depth++;
        else if (src[end] === '}' && --depth === 0) break;
      }
      for (const s of src.slice(m.index!, end).matchAll(/'([a-z][\w.-]*)'/gi)) if (s[1].includes('.')) ids.add(s[1]);
    }
  }
  if (Object.values(CODE).some((src) => src.includes('data-goto={hubCardTarget(id)}'))) {
    for (const card of WIDGETS) ids.add(hubCardTarget(card.id));
  }
  return ids;
};

const linksOf = (text: string) => [...text.matchAll(/\]\(ui:([\w.-]+)\)/g)].map((m) => m[1]);

describe('help links that point at the screen', () => {
  const ids = markedIds();

  it('finds the markers', () => {
    for (const id of ['settings.tab.paths', 'settings.mode.simple', 'shell.play', 'shell.wiki', 'health.part.mods', 'health.tab.problems']) expect(ids).toContain(id);
  });

  it('every ui: link in every language names a marker in the code', () => {
    const missing: string[] = [];
    for (const [path, text] of Object.entries(DOCS)) for (const id of linksOf(text)) if (!ids.has(id)) missing.push(`${path}: ${id}`);
    expect(missing).toEqual([]);
    expect(Object.values(DOCS).some((t) => linksOf(t).length > 0)).toBe(true);
  });

  it('each language links the same ids as English on each page', () => {
    const byPage = (lang: string) =>
      Object.fromEntries(
        Object.entries(DOCS)
          .filter(([p]) => p.includes(`/docs/app/${lang}/`))
          .map(([p, t]) => [p.split('/').pop()!, linksOf(t).sort().join(',')])
      );
    const en = byPage('en');
    for (const lang of ['es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN']) expect(byPage(lang), lang).toEqual(en);
  });
});
