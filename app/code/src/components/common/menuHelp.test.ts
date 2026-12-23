import { describe, expect, it } from 'vitest';
import { HELP_SECTIONS, HELP_SLOT, HelpNode, KIND_HELP, sectionHeadings, sectionOf, MISSING_HELP_CAP, MISSING_HELP_KEY, helpKeysFrom, missingKeyOf, pageOfHelpId, readMissingHelp, recordMissingHelp, resolveHelp, withHelp } from './menuHelp';
import { FILL_ORDER, MORE_SLOT, Slot, flattenGroups, layoutRadial, ringCount } from './radialRules';
import { groupMenuActions, groupMenuPlan } from '../../utils/groupPanel';
import { buildModItemMenu } from '../../utils/modItemMenu';
import { shapeModItem } from '../../utils/modItem';
import type { ModInfo } from '../../types';

type It = { label: string; slot?: Slot; danger?: boolean; pinned?: boolean; separatorBefore?: boolean; children?: It[]; onSelect: () => void };
const item = (label: string, slot?: Slot, danger = false): It => ({ label, onSelect: () => undefined, ...(slot ? { slot } : {}), ...(danger ? { danger } : {}) });
const help = (): It => ({ label: 'Help', slot: HELP_SLOT, pinned: true, separatorBefore: true, onSelect: () => undefined });
const fold = (children: It[]): It => ({ label: 'Other…', children, onSelect: () => undefined });
const many = (n: number) => Array.from({ length: n }, (_, i) => item(`m${i}`));

/** Help on the first ring at its slot, last in the list after a line, the two-ring cap kept. */
const checkMenu = (menu: It[]) => {
  const out = withHelp(menu, help(), fold);
  if (menu.length === 0) return expect(out).toEqual([]);
  expect(out.filter((i) => i.label === 'Help')).toHaveLength(1);
  expect(out[out.length - 1].label).toBe('Help');
  expect(out[out.length - 1].separatorBefore).toBe(true);
  const list = flattenGroups(out);
  expect(list[list.length - 1].label).toBe('Help');
  expect(layoutRadial(out).slots[HELP_SLOT]?.label).toBe('Help');
  expect(ringCount(out)).toBeLessThanOrEqual(Math.max(2, ringCount(menu)));
  // Nothing lost: every item is still there, on a ring or inside the fold.
  expect(list.map((i) => i.label).sort()).toEqual([...flattenGroups(menu).map((i) => i.label), 'Help'].sort());
};

describe('Help in every right-click menu', () => {
  it('has a fixed slot of its own: not More, not the remove corner, not the default flick', () => {
    expect(HELP_SLOT).toBe('NW');
    expect(HELP_SLOT).not.toBe(MORE_SLOT);
    expect(['N', 'SE']).not.toContain(HELP_SLOT);
    expect(FILL_ORDER).toContain(HELP_SLOT);
  });

  it('is in every menu, from one item to two full rings, at NW and last in the list', () => {
    for (let n = 0; n <= 20; n++) checkMenu(many(n));
  });

  it('keeps two rings at most: a full two-ring menu folds its last two plain items', () => {
    const menu = many(15);
    expect(ringCount(menu)).toBe(2);
    expect(ringCount([...menu, help()])).toBe(3);
    const out = withHelp(menu, help(), fold);
    expect(ringCount(out)).toBe(2);
    const group = out.find((i) => i.children);
    expect(group?.children?.map((c) => c.label)).toEqual(['m13', 'm14']);
  });

  it('never folds what has a direction, removes, or is a group', () => {
    const menu = [...many(12), item('del', 'SE', true), item('east', 'E'), fold([item('a'), item('b')])];
    const out = withHelp(menu, help(), fold);
    const group = out.find((i) => i.label === 'Other…' && i.children?.every((c) => c.label.startsWith('m')));
    expect(group?.children?.map((c) => c.label)).toEqual(['m10', 'm11']);
    expect(layoutRadial(out).slots.SE?.label).toBe('del');
    checkMenu(menu);
  });

  it('wins NW over an item asking for it, which takes another direction', () => {
    const out = withHelp([item('diagnosis', 'NW'), item('open', 'N')], help(), fold);
    const ring = layoutRadial(out);
    expect(ring.slots.NW?.label).toBe('Help');
    expect(Object.values(ring.slots).map((i) => i?.label)).toContain('diagnosis');
    expect(ring.more).toEqual([]);
  });

  it('is said once: a Help already there is replaced', () => {
    const once = withHelp([item('a')], help(), fold);
    const twice = withHelp(once, help(), fold);
    expect(twice.map((i) => i.label)).toEqual(['a', 'Help']);
  });

  it('fits the group heading menus and the shared mod menu, every shape', () => {
    const mods = [
      { mod_id: 'A', enabled: true },
      { mod_id: 'B', enabled: false },
    ];
    const shapes = [{ name: 'Cars', mods: ['A', 'B'], image: 'cars.png', color: 'sky' }, { name: 'Empty', mods: [] }, { name: 'Cars', mods: ['A'], hidden: true }];
    for (const g of shapes) for (const m of [mods, [mods[0]], []]) for (const open of [true, false]) {
      const plan = groupMenuPlan(groupMenuActions(g, m, open)).map((e) => ({ label: e.action, onSelect: () => undefined, ...(e.slot ? { slot: e.slot } : {}), ...(e.danger ? { danger: true } : {}) }) as It);
      checkMenu(plan);
      const ring = layoutRadial(withHelp(plan, help(), fold));
      if (plan.some((e) => e.label === 'open')) expect(ring.slots.N?.label).toBe('open');
      if (plan.some((e) => e.label === 'delete')) expect(ring.slots.SE?.label).toBe('delete');
    }
    const mod = { mod_id: 'Brita', name: 'Brita', enabled: true, workshop_id: '1', version: '1', requires: [], dependencies: [] } as unknown as ModInfo;
    const s = shapeModItem({ id: 'Brita', mod });
    const t = (k: string) => k;
    const full = buildModItemMenu(t, s, { openWindow: () => undefined, toggle: () => undefined, openWorkshop: () => undefined, openFolder: () => undefined, diagnosis: () => undefined, showInModList: () => undefined, favorite: { on: false, toggle: () => undefined }, pin: { label: 'pin', onSelect: () => undefined, slot: 'W' }, copyId: () => undefined });
    checkMenu(full as It[]);
    checkMenu(buildModItemMenu(t, s, {}) as It[]);
  });
});

/** A plain element chain: [nearest, …, outermost], each with its attributes. */
const chain = (...attrs: Record<string, string>[]): HelpNode => {
  let parent: HelpNode | null = null;
  for (const a of [...attrs].reverse()) {
    const node: HelpNode = { getAttribute: (n: string) => a[n] ?? null, parentElement: parent };
    parent = node;
  }
  return parent!;
};

describe('which help Help opens', () => {
  const pages = {
    'mod-list': '# Mod List\n[Filters](ui:modlist.filters) and [Auto-sort](ui:modlist.autosort).',
    workspace: '# Workspace\n[the modules](ui:shell.modules)',
    hub: '# Hub\n[Play](ui:shell.play)',
    settings: '# Settings\n[Play](ui:shell.play)',
  };

  it('reads the markers from the clicked element up, nearest first, never inside the help', () => {
    expect(helpKeysFrom(chain({}, { 'data-help': 'modlist.filters' }, {}, { 'data-help': 'modlist.controls' }))).toEqual(['modlist.filters', 'modlist.controls']);
    expect(helpKeysFrom(chain({ 'data-help': 'x.a' }, { 'data-help-panel': '' }))).toEqual([]);
    expect(helpKeysFrom(null)).toEqual([]);
  });

  it('finds the page that links a marker, the screen in front first', () => {
    expect(pageOfHelpId('shell.play', pages, 'settings')).toBe('settings');
    expect(pageOfHelpId('shell.play', pages, 'mod-list')).toBe('hub');
    expect(pageOfHelpId('nobody.links', pages, 'hub')).toBeNull();
  });

  it('opens the nearest marker a page links, focused on it', () => {
    expect(resolveHelp({ keys: ['modlist.filters'], kind: 'filter' }, pages, 'hub')).toEqual({ page: 'mod-list', focus: 'modlist.filters', key: 'modlist.filters', missing: [], by: 'marker' });
  });

  it('notes a marker no page links and goes on up', () => {
    const a = resolveHelp({ keys: ['modlist.newThing', 'modlist.autosort'], kind: 'button' }, pages, 'mod-list');
    expect(a).toEqual({ page: 'mod-list', focus: 'modlist.autosort', key: 'modlist.autosort', missing: ['modlist.newThing'], by: 'marker' });
  });

  it("then the kind's page, then the screen's, noting the thing", () => {
    expect(KIND_HELP.module).toBe('workspace');
    expect(resolveHelp({ keys: [], kind: 'module', label: 'Monitor' }, pages, 'hub')).toEqual({ page: 'workspace', missing: [], by: 'kind' });
    expect(resolveHelp({ keys: [], kind: 'button', label: 'Clear  log' }, pages, 'monitor')).toEqual({ page: 'monitor', missing: ['monitor/button: Clear log'], by: 'screen' });
    // A marker without a page is noted itself, not the thing again.
    expect(resolveHelp({ keys: ['x.y'], kind: 'button', label: 'Go' }, pages, 'hub').missing).toEqual(['x.y']);
  });

  it('notes nothing for a right-click inside the help itself', () => {
    expect(resolveHelp({ keys: [], kind: 'button', label: 'All screens', inHelp: true }, pages, 'hub')).toEqual({ page: 'hub', missing: [], by: 'screen' });
  });

  it("leaves the player's own content out of the note", () => {
    expect(missingKeyOf({ keys: [], kind: 'row', label: 'Brita weapons' }, 'mod-list')).toBe('mod-list/row');
    expect(missingKeyOf({ keys: [], kind: 'line', label: 'ERROR at 12' }, 'monitor')).toBe('monitor/line');
    expect(missingKeyOf({ keys: [], kind: null }, 'hub')).toBe('hub/place');
  });

  it('opens every marker the shipped help links on its page', () => {
    const DOCS = import.meta.glob('../../../../../docs/app/en/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const shipped = Object.fromEntries(Object.entries(DOCS).map(([p, t]) => [p.replace(/^.*\/([^/]+)\.md$/, '$1'), t]));
    for (const [page, text] of Object.entries(shipped)) {
      for (const m of text.matchAll(/\]\(ui:([\w.-]+)\)/g)) {
        const a = resolveHelp({ keys: [m[1]] }, shipped, page);
        expect(a.by).toBe('marker');
        expect(a.page).toBe(page);
      }
    }
  });
});

describe('markers whose help is a section of a page', () => {
  const ALL = import.meta.glob('../../../../../docs/app/*/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const CODE = import.meta.glob('../../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const pagesOf = (lang: string) =>
    Object.fromEntries(Object.entries(ALL).filter(([p]) => p.includes(`/docs/app/${lang}/`)).map(([p, t]) => [p.replace(/^.*\/([^/]+)\.md$/, '$1'), t]));
  const en = pagesOf('en');

  it('names a heading the English page has, and each language has the same sections', () => {
    for (const [key, s] of Object.entries(HELP_SECTIONS)) {
      expect(sectionOf(key, en), key).not.toBeNull();
      for (const lang of ['es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN']) {
        expect(sectionHeadings(pagesOf(lang)[s.page] ?? '').length, `${lang} ${s.page}`).toBe(sectionHeadings(en[s.page]).length);
      }
    }
  });

  it('is a marker in the code', () => {
    const code = Object.values(CODE).join('\n');
    for (const key of Object.keys(HELP_SECTIONS)) expect(code.includes(`data-help="${key}"`), key).toBe(true);
  });

  it('opens its section when no page links the marker itself', () => {
    const a = resolveHelp({ keys: ['monitor.log', 'shell.modules'], kind: 'panel' }, en, 'monitor');
    expect(a.by).toBe('section');
    expect(a.page).toBe('monitor');
    expect(sectionHeadings(en.monitor)[a.section!]).toBe('The log viewer');
    expect(a.missing).toEqual([]);
  });
});

describe('the "help still to write" note', () => {
  const memory = () => {
    const kept: Record<string, string> = {};
    return { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), kept };
  };

  it('counts each key, newest first, and logs it once per session', () => {
    const store = memory();
    const logged = new Set<string>();
    const log: string[] = [];
    recordMissingHelp(['a/button: Go'], (t) => log.push(t), 1, store, logged);
    recordMissingHelp(['b.key'], (t) => log.push(t), 2, store, logged);
    const list = recordMissingHelp(['a/button: Go'], (t) => log.push(t), 3, store, logged);
    expect(list).toEqual([
      { key: 'a/button: Go', count: 2, at: 3 },
      { key: 'b.key', count: 1, at: 2 },
    ]);
    expect(log).toEqual(['Help still to write: a/button: Go', 'Help still to write: b.key']);
    expect(readMissingHelp(store)).toEqual(list);
  });

  it('keeps at most the cap, dropping the oldest, and survives a broken value', () => {
    const store = memory();
    const keys = Array.from({ length: MISSING_HELP_CAP + 5 }, (_, i) => `k${i}`);
    const list = recordMissingHelp(keys, () => undefined, 1, store, new Set());
    expect(list).toHaveLength(MISSING_HELP_CAP);
    expect(list[0].key).toBe(`k${MISSING_HELP_CAP + 4}`);
    store.setItem(MISSING_HELP_KEY, '{not json');
    expect(readMissingHelp(store)).toEqual([]);
    store.setItem(MISSING_HELP_KEY, JSON.stringify([{ key: 'ok', count: 2, at: 5 }, { nope: 1 }]));
    expect(readMissingHelp(store)).toEqual([{ key: 'ok', count: 2, at: 5 }]);
  });
});
