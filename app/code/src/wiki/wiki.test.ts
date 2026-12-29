import { describe, expect, it } from 'vitest';
import { PARTS, WIKI_LANGS, allWikiPages, pageOfHelp, parseHeader, wikiIds, wikiPage, wikiPages } from './wikiPages';
import { parseShowMe } from './showMe';
import { parseBlocks } from './wikiBlocks';
import { wikiImageUrl } from './wikiImages';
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

  it('lists a shelf by its pages\' order, the rest by name after them', () => {
    const lessons = wikiPages('es', 'modding').map((p) => p.id);
    expect(lessons.slice(0, 7)).toEqual(['what-is-a-mod', 'make-a-mod', 'change-an-item', 'first-lua', 'patch-another-mod', 'test-your-mod', 'share-your-mod']);
    expect(wikiPages('en', 'studio')[0].id).toBe('index');
  });

  it('has every page in every language', () => {
    for (const lang of WIKI_LANGS) expect(allWikiPages().filter((p) => p.lang === lang).map((p) => p.id).sort(), lang).toEqual(wikiIds().sort());
  });

  it('has the Steam page in all 7 languages', () => {
    for (const lang of WIKI_LANGS) expect(wikiPage('steam', lang)?.lang, lang).toBe(lang);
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

describe('the page blocks', () => {
  it('keeps example indentation, blank lines and literal Markdown intact', () => {
    const text = '  local x = 1\n\n# literal\n- raw  ';
    expect(parseBlocks('```lua\n' + text + '\n```\nAfter')).toEqual([
      { kind: 'code', language: 'lua', text },
      { kind: 'para', text: 'After' },
    ]);
  });
  it('reads a figure with its caption', () => {
    expect(parseBlocks('![The folder map](img:folder-map)\n*Where the game looks.*\n\nText')).toEqual([
      { kind: 'figure', id: 'folder-map', alt: 'The folder map', caption: 'Where the game looks.' },
      { kind: 'para', text: 'Text' },
    ]);
  });

  it('keeps a figure without a caption and does not eat the next paragraph', () => {
    expect(parseBlocks('![a](img:x)\n\nPlain words')).toEqual([
      { kind: 'figure', id: 'x', alt: 'a', caption: '' },
      { kind: 'para', text: 'Plain words' },
    ]);
  });

  it('reads a table', () => {
    expect(parseBlocks('| Kind | Place |\n| --- | --- |\n| Workshop | Steam |\n| Local | `Zomboid/mods` |\n\nafter')).toEqual([
      { kind: 'table', head: ['Kind', 'Place'], rows: [['Workshop', 'Steam'], ['Local', '`Zomboid/mods`']] },
      { kind: 'para', text: 'after' },
    ]);
  });

  it('leaves a lone pipe line as text', () => {
    expect(parseBlocks('| not a table')).toEqual([{ kind: 'para', text: '| not a table' }]);
  });

  it('reads a note, joining its lines', () => {
    expect(parseBlocks('Before\n> one\n> two\n\nAfter')).toEqual([
      { kind: 'para', text: 'Before' },
      { kind: 'note', text: 'one two' },
      { kind: 'para', text: 'After' },
    ]);
  });

  it('still reads headings, lists and numbering of sections', () => {
    const blocks = parseBlocks('# T\n\n## A\n- x\n  more\n- y\n\n## B\n1. one\n2. two');
    expect(blocks).toEqual([
      { kind: 'heading', level: 1, text: 'T', section: undefined },
      { kind: 'heading', level: 2, text: 'A', section: 0 },
      { kind: 'list', ordered: false, items: ['x more', 'y'] },
      { kind: 'heading', level: 2, text: 'B', section: 1 },
      { kind: 'list', ordered: true, items: ['one', 'two'] },
    ]);
  });

  it('has no image for an unknown id', () => {
    expect(wikiImageUrl('does-not-exist', 'es')).toBeNull();
  });
});

describe('the playable workshop', () => {
  it('keeps the tested B42 map layout and recipe checks across languages', () => {
    for (const lang of WIKI_LANGS) {
      const map = wikiPage('field-map', lang)!.body;
      for (const step of ['300 × 300', '256 × 256', 'BMP to TMX', 'Generate Lots', '.tbx', '.tmx']) expect(map).toContain(step);
      expect(map).toContain('common/media/maps/FieldLabTown');
      expect(map).not.toContain('42/media/maps/FieldLabTown');
      for (const file of ['42_40.lotheader', 'world_42_40.lotpack', 'chunkdata_42_40.bin']) expect(map).toContain(file);
      expect(wikiPage('field-actions', lang)!.body).toContain('ISEntityUI.FindCraftSurface(player, 2)');
      expect(wikiPage('recover-world', lang)!.body).toContain('map_ver.bin');
      expect(wikiPage('game-sandbox', lang)!.body).toContain('DayLength = 3');
    }
  });

  it('ships every lesson and the same scripts in every language', () => {
    const ids = 'field-lab field-recipe field-check field-loot field-menu field-translate field-mp field-actions field-release field-map field-port field-assets first-day game-status game-utility game-sandbox game-craft game-vehicles recover-world join-world change-an-item first-lua'.split(' ');
    for (const id of ids) for (const lang of WIKI_LANGS) {
      const page = wikiPage(id, lang);
      expect(page?.lang, id).toBe(lang);
      const code = (language: string) => parseBlocks(wikiPage(id, language)!.body).filter(block => block.kind === 'code');
      const blocks = code(lang);
      if (id === 'field-translate') {
        expect(blocks).toHaveLength(lang === 'en' ? 3 : 6);
        for (const block of blocks) expect(Object.keys(JSON.parse(block.text))).toHaveLength(1);
      } else {
        expect(blocks).toEqual(code('en'));
        if (['field-lab', 'field-recipe', 'field-menu', 'field-check', 'field-loot', 'change-an-item', 'first-lua'].includes(id)) expect(blocks).toHaveLength(1);
      }
    }
  });
});
