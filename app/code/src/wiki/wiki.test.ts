import { describe, expect, it } from 'vitest';
import { PARTS, WIKI_LANGS, allWikiPages, pageOfHelp, parseHeader, wikiIds, wikiPage } from './wikiPages';
import { parseShowMe } from './showMe';
import { HELP_SECTIONS } from '../components/common/menuHelp';
import { SHORTCUTS_PAGE } from '../components/common/shortcutsPage';

const CODE = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const markedIds = (): Set<string> => {
  const ids = new Set<string>();
  for (const src of Object.values(CODE)) {
    for (const m of src.matchAll(/data-help="([a-z][\w-]*\.[\w.-]+)"/g)) ids.add(m[1]);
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
  return ids;
};

const en = allWikiPages().filter((p) => p.lang === 'en');

describe('the wiki pages', () => {
  it('reads a header', () => {
    const { fields, body } = parseHeader('---\nid: a\naliases: x, y\n---\n# A\n\ntext');
    expect(fields).toEqual({ id: 'a', aliases: 'x, y' });
    expect(body).toBe('# A\n\ntext');
  });

  it('has a page on every shelf, one id each, in the folder of its part', () => {
    for (const part of PARTS) expect(en.some((p) => p.part === part), part).toBe(true);
    expect(new Set(en.map((p) => p.id)).size).toBe(en.length);
    for (const p of allWikiPages()) expect(p.folder, `${p.lang}/${p.id}`).toBe(p.lang === 'en' ? p.part : en.find((e) => e.id === p.id)?.part);
  });

  it('has every page in every language', () => {
    for (const lang of WIKI_LANGS) expect(allWikiPages().filter((p) => p.lang === lang).map((p) => p.id).sort(), lang).toEqual(wikiIds().sort());
  });

  it('has no translation older than its English page', () => {
    const stale = allWikiPages().filter((p) => p.lang !== 'en' && p.version < (en.find((e) => e.id === p.id)?.version ?? 0));
    expect(stale.map((p) => `${p.lang}/${p.id} v${p.version}`)).toEqual([]);
  });

  it('links only pages that exist and Show me actions it can run', () => {
    const bad: string[] = [];
    const ids = markedIds();
    for (const p of en) for (const r of p.related) if (!wikiPage(r, 'en')) bad.push(`${p.id} related ${r}`);
    for (const p of allWikiPages()) {
      for (const m of p.body.matchAll(/\]\((?:wiki|help):([\w.-]+)\)/g)) if (m[1] !== SHORTCUTS_PAGE && !wikiPage(m[1], 'en')) bad.push(`${p.lang}/${p.id} -> ${m[1]}`);
      for (const m of p.body.matchAll(/\]\(show:([\w.-]+)\)/g)) {
        const a = parseShowMe(m[1]);
        if (!a || ('id' in a && !ids.has(a.id))) bad.push(`${p.lang}/${p.id} show ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('F1 and the data-help ids', () => {
  it('opens the page that covers the control', () => {
    expect(pageOfHelp('settings.look.textSize')).toBe('look');
    expect(pageOfHelp('settings.app.kept')).toBe('kept-versions');
    expect(pageOfHelp('settings.paths.game')).toBe('settings');
    expect(pageOfHelp('shell.taskbar')).toBe('workspace');
    expect(pageOfHelp('nothing.here')).toBeNull();
  });

  it('has a page for every data-help id in the code', () => {
    const ids = markedIds();
    expect(ids.size).toBeGreaterThan(40);
    const linked = (id: string) => en.some((p) => p.body.includes(`](ui:${id})`));
    const missing = [...ids].filter((id) => !pageOfHelp(id) && !linked(id) && !HELP_SECTIONS[id]);
    expect(missing).toEqual([]);
  });
});
