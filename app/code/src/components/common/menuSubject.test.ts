import { describe, expect, it } from 'vitest';
import { SubjectMenuItem, SubjectNode, TWO_RINGS, combineSubjectMenu, findSubject, menuAtSubject, namedSubject, linesAround, pagerItems, parsePage, searchTextOfLine, subjectItems, subjectLabel, withSubjectOffers } from './menuSubject';

/** A plain stand-in for an element: tag, attributes, text, children. */
type Fake = SubjectNode & { children: Fake[]; attrs: Record<string, string>; heading?: Fake };
const el = (tagName: string, attrs: Record<string, string> = {}, children: Fake[] = [], text = ''): Fake => {
  const node: Fake = {
    tagName,
    attrs,
    children,
    parentElement: null,
    getAttribute: (n) => attrs[n] ?? null,
    textContent: text || null,
    querySelector: () => node.heading ?? null,
  };
  for (const c of children) c.parentElement = node;
  return node;
};

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}(${Object.values(o).join('|')})` : k);
const noop = { press: () => undefined, copy: () => undefined, openAppearance: () => undefined };
const item = (label: string, extra: Partial<SubjectMenuItem> = {}): SubjectMenuItem => ({ label, onSelect: () => undefined, ...extra });

describe('the subject of a right-click', () => {
  it('is the nearest thing that says or plainly is something, below the element whose menu opens', () => {
    const icon = el('svg');
    const button = el('BUTTON', { title: 'Sort the list' }, [icon], 'Auto-sort');
    const panel = el('DIV', { 'data-menu-subject': 'panel' }, [button]);
    const main = el('MAIN', { 'data-menu-subject': 'background' }, [panel]);
    const f = findSubject(icon, main);
    expect(f).toMatchObject({ kind: 'button', own: false, explicit: false });
    expect(f!.el).toBe(button);
    expect(subjectLabel(f!)).toBe('Auto-sort');
    // On the panel's empty part: the panel.
    expect(findSubject(panel, main)).toMatchObject({ kind: 'panel', own: false });
    // On the background itself: the place's own subject, which only names the centre.
    expect(findSubject(main, main)).toMatchObject({ kind: 'background', own: true, explicit: true });
  });

  it('leaves text fields alone, and a code editor or a menu', () => {
    const input = el('INPUT');
    const main = el('MAIN', {}, [el('DIV', { 'data-menu-subject': 'panel' }, [input])]);
    expect(findSubject(input, main)?.kind).toBe('input');
    const area = el('DIV', { contenteditable: 'true' });
    el('MAIN', {}, [area]);
    expect(findSubject(area, null)?.kind).toBe('input');
    const editor = el('DIV');
    editor.classList = { contains: (c) => c === 'monaco-editor' };
    const inEditor = el('SPAN');
    editor.children.push(inEditor);
    inEditor.parentElement = editor;
    expect(findSubject(inEditor, null)).toBeNull();
    const none = el('DIV', { 'data-menu-subject': 'none' }, [el('BUTTON')]);
    expect(findSubject(none.children[0], null)).toBeNull();
  });

  it("a button that fills the thing whose menu opens is that thing's face (a tile)", () => {
    const tile = el('BUTTON', {}, [], 'Mod List');
    const wrap = el('DIV', { 'data-menu-subject': 'module' }, [tile]);
    expect(findSubject(tile, wrap, (a) => a === tile)).toMatchObject({ kind: 'button', own: true });
    expect(findSubject(tile, wrap, () => false)).toMatchObject({ kind: 'button', own: false });
  });

  it('stops at the element whose menu opens: nothing above it counts', () => {
    const plain = el('DIV');
    const row = el('DIV', {}, [plain]);
    el('DIV', { 'data-menu-subject': 'panel' }, [row]);
    expect(findSubject(plain, row)).toBeNull();
    // Opened from a portal (not under its element): the whole way up.
    expect(findSubject(plain, el('MAIN'))?.kind).toBe('panel');
  });

  it("names it by kind; a panel by its heading, a picture by its description", () => {
    expect(namedSubject(t, 'button', 'Auto-sort')).toBe('contextMenu.subject.named(contextMenu.kind.button|Auto-sort)');
    expect(namedSubject(t, 'panel', '')).toBe('contextMenu.kind.panel');
    const panel = el('DIV', { 'data-menu-subject': 'card' });
    panel.heading = el('H3', {}, [], '  Your   collection ');
    expect(subjectLabel({ kind: 'card', el: panel, own: false, explicit: true })).toBe('Your collection');
    expect(subjectLabel({ kind: 'image', el: el('IMG', { alt: 'Poster' }), own: false, explicit: false })).toBe('Poster');
    expect(subjectLabel({ kind: 'mod', el: el('DIV', { 'data-menu-label': 'Hot Brass' }), own: false, explicit: true })).toBe('Hot Brass');
  });
});

describe("a subject's items", () => {
  it('a button: press it, copy its words and help, the look of buttons', () => {
    const b = el('BUTTON', { title: 'Sort the list by what each mod needs' }, [], 'Auto-sort');
    const items = subjectItems({ kind: 'button', el: b, own: false, explicit: false }, t, noop);
    expect(items.map((i) => i.label)).toEqual(['contextMenu.subject.press', 'contextMenu.subject.copyText', 'contextMenu.subject.copyHelp', 'contextMenu.subject.buttonLook']);
    expect(items[0].title).toBe('Sort the list by what each mod needs');
    const off = el('BUTTON', {}, [], 'Play');
    off.disabled = true;
    const first = subjectItems({ kind: 'button', el: off, own: false, explicit: false }, t, noop)[0];
    expect(first.disabled).toBe(true);
    // No help apart from its words: no "copy its help".
    expect(subjectItems({ kind: 'button', el: off, own: false, explicit: false }, t, noop).map((i) => i.label)).not.toContain('contextMenu.subject.copyHelp');
  });
  it('a picture: its description, and its address only when on the web', () => {
    const local = el('IMG', { alt: 'Poster', src: 'asset://x.png' });
    expect(subjectItems({ kind: 'image', el: local, own: false, explicit: false }, t, noop).map((i) => i.label)).toEqual(['contextMenu.subject.copyImageText']);
    const web = el('IMG', { alt: 'Poster', src: 'https://example.com/p.png' });
    expect(subjectItems({ kind: 'image', el: web, own: false, explicit: false }, t, noop)).toHaveLength(2);
  });
});

describe("the subject's items and the place's", () => {
  const screen = [item('Look…', { slot: 'N', lookScope: 'screen' }), item('Move to the bar', { slot: 'E' }), item('Copy its text')];

  it("the subject's first, then the place's after a line, the same label said once, the place's slots freed", () => {
    const own = [item('Press it'), item('Copy its text'), item('Look of buttons…')];
    const out = combineSubjectMenu(own, screen, 'button', (k) => k);
    expect(out.map((i) => i.label)).toEqual(['Press it', 'Copy its text', 'Look of buttons…', 'contextMenu.look.screen', 'Move to the bar']);
    expect(out[3].separatorBefore).toBe(true);
    expect(out.slice(3).every((i) => i.slot === undefined)).toBe(true);
  });

  it("a panel's look is its place's look, offered as its own", () => {
    const out = combineSubjectMenu([item('Copy its title')], screen, 'panel', (k) => k);
    expect(out[1]).toMatchObject({ label: 'contextMenu.subject.look.panel', title: 'contextMenu.subject.panelLookTitle.screen', lookScope: 'screen' });
    expect(out.filter((i) => i.lookScope)).toHaveLength(1);
  });

  it('stays within two rings: past them the place waits in one group', () => {
    const many = Array.from({ length: 14 }, (_, i) => item(`place ${i}`));
    const own = [item('Press it'), item('Copy its text'), item('Look of buttons…')];
    const out = combineSubjectMenu(own, many, 'button', (k) => k, 'Mod List');
    expect(out.length).toBeLessThanOrEqual(TWO_RINGS);
    expect(out[out.length - 1]).toMatchObject({ label: 'Mod List…' });
    expect(out[out.length - 1].children).toHaveLength(14);
  });

  it('nothing of its own: the place as it was (its look named)', () => {
    expect(combineSubjectMenu([], screen, 'mod', (k) => k).map((i) => i.label)).toEqual(['contextMenu.look.screen', 'Move to the bar', 'Copy its text']);
  });
});

describe("the menu of the element whose menu opens", () => {
  // A Mod List group heading: a div role="button" with its own menu, a fold button, a picture
  // (no description), its name, and the buttons on its right.
  const heading = () => {
    const chevron = el('BUTTON', { 'aria-label': 'Fold' });
    const thumb = el('IMG', { alt: '', src: 'asset://g.png' });
    const name = el('SPAN', {}, [], 'NPCs (opcional)');
    const count = el('SPAN', {}, [], '3/5');
    const label = el('DIV', {}, [thumb, name, count]);
    const allOn = el('BUTTON', {}, [], 'All on');
    const head = el('DIV', { role: 'button', tabindex: '0', 'aria-label': 'NPCs (opcional)', title: 'Select the group' }, [chevron, label, allOn]);
    const list = el('DIV', {}, [head]);
    const main = el('MAIN', { 'data-menu-subject': 'background' }, [list]);
    return { head, name, count, label, thumb, allOn, main };
  };
  const group = [item('Open in panel', { slot: 'N' }), item('Fold', { slot: 'E' }), item('On / off…', { slot: 'S' }), item('Rename', { slot: 'W' }), item('Delete group', { slot: 'SE' })];
  const press = () => [item('contextMenu.subject.press')];

  it("a group heading's right-click is the group's menu, as it was given, never \"Press\" first", () => {
    const h = heading();
    for (const target of [h.head, h.name, h.count, h.label]) {
      const f = findSubject(target, h.head, () => false);
      expect(f).toMatchObject({ kind: 'button', own: true });
      expect(f!.el).toBe(h.head);
      const out = menuAtSubject(f, group, press, (k) => k);
      expect(out.items).toBe(group);
      expect(out.centre).toBe('keep');
    }
  });

  it('a picture without a description inside it changes nothing: the group keeps its items and its name', () => {
    const h = heading();
    const f = findSubject(h.thumb, h.head, () => false);
    expect(f).toMatchObject({ kind: 'image', own: false });
    const out = menuAtSubject(f, group, (x) => subjectItems(x, t, noop), (k) => k);
    expect(out.items.map((i) => i.label)).toEqual(group.map((i) => i.label));
    expect(out.items[0].slot).toBe('N');
    expect(out.centre).toBe('keep');
  });

  it("a button inside it offers its own first, the group's after a line", () => {
    const h = heading();
    const f = findSubject(h.allOn, h.head, () => false);
    const out = menuAtSubject(f, group, press, (k) => k);
    expect(out.items[0].label).toBe('contextMenu.subject.press');
    expect(out.items.slice(1).map((i) => i.label)).toEqual(group.map((i) => i.label));
    expect(out.centre).toBe('found');
  });

  it('the screen around it (its menu opening instead) finds the heading as a button that is not its own', () => {
    const h = heading();
    expect(findSubject(h.name, h.main, () => false)).toMatchObject({ kind: 'button', own: false });
  });
});

describe('fields, lists, groups, pages, lines and links', () => {
  // A fake with the extra fields a field or a list has, and a querySelectorAll over its children.
  const withAll = (node: Fake): Fake => {
    const walk = (n: Fake): Fake[] => n.children.flatMap((c) => [c, ...walk(c)]);
    node.querySelectorAll = (sel: string) => walk(node).filter((c) => /BUTTON/.test(c.tagName) || (sel.includes('role') && ['tab', 'radio', 'option'].includes(c.attrs.role)));
    return node;
  };
  const field = { cut: () => undefined, paste: () => undefined, selectAll: () => undefined, clear: () => undefined };
  const acts = { ...noop, field };
  const labels = (xs: SubjectMenuItem[]) => xs.map((i) => i.label);

  it('a text field: a search box by its marker, any other field; a tick is a button', () => {
    const search = el('INPUT', { 'data-screen-search': '', 'aria-label': 'Workshop' });
    el('MAIN', {}, [search]);
    const f = findSubject(search, null)!;
    expect(f.kind).toBe('search');
    expect(subjectLabel(f)).toBe('Workshop');
    expect(namedSubject(t, f.kind, subjectLabel(f))).toBe('contextMenu.subject.named(contextMenu.kind.search|Workshop)');
    expect(findSubject(el('TEXTAREA', { placeholder: 'Notes' }), null)?.kind).toBe('input');
    expect(findSubject(el('INPUT', { type: 'checkbox' }), null)?.kind).toBe('button');
  });

  it('a field with text: cut, copy, paste, select all, clear; empty: paste only; read-only: no cut, paste or clear', () => {
    const full = el('INPUT', { 'data-screen-search': '' });
    full.value = 'hydrocraft';
    expect(labels(subjectItems(findSubject(full, null)!, t, acts))).toEqual([
      'contextMenu.field.cut', 'contextMenu.field.copy', 'contextMenu.field.paste', 'contextMenu.field.selectAll', 'contextMenu.field.clearSearch',
    ]);
    const empty = el('INPUT');
    empty.value = '';
    expect(labels(subjectItems(findSubject(empty, null)!, t, acts))).toEqual(['contextMenu.field.paste']);
    const ro = el('INPUT', { readonly: '' });
    ro.value = 'x';
    expect(labels(subjectItems(findSubject(ro, null)!, t, acts))).toEqual(['contextMenu.field.copy', 'contextMenu.field.selectAll']);
    const secret = el('INPUT', { type: 'password' });
    secret.value = 'k';
    expect(labels(subjectItems(findSubject(secret, null)!, t, acts))).not.toContain('contextMenu.field.copy');
  });

  it("an input's menu is the app's now: its items first, the place's after", () => {
    const input = el('INPUT');
    input.value = 'a';
    const main = el('MAIN', { 'data-menu-subject': 'background' }, [input]);
    const f = findSubject(input, main)!;
    const out = menuAtSubject(f, [item('Look…', { lookScope: 'screen' })], (x) => subjectItems(x, t, acts), (k) => k);
    expect(out.centre).toBe('found');
    expect(out.items[0].label).toBe('contextMenu.field.cut');
    expect(out.items[out.items.length - 1].label).toBe('contextMenu.look.screen');
  });

  it('a list: its options to pick (the chosen one ticked), back to the default when marked and not chosen', () => {
    const list = el('SELECT', { 'data-menu-subject': 'filter', 'data-menu-default': '42', 'aria-label': 'Build' });
    list.options = [{ value: '42', text: 'Build 42' }, { value: '41', text: 'Build 41' }, { value: '', text: 'Any build' }];
    list.value = '41';
    const f = findSubject(list, null)!;
    expect(f.kind).toBe('filter');
    expect(subjectLabel(f)).toBe('Build 41');
    let chosen = '';
    const items = subjectItems(f, t, { ...acts, choose: (_l, v) => (chosen = v) });
    expect(labels(items)).toEqual(['Build 42', '✓ Build 41', 'Any build', 'contextMenu.option.reset.filter']);
    items[3].onSelect();
    expect(chosen).toBe('42');
    list.value = '42';
    expect(labels(subjectItems(f, t, acts))).not.toContain('contextMenu.option.reset.filter');
    // An unmarked list is a choice.
    expect(findSubject(el('SELECT'), null)?.kind).toBe('choice');
  });

  it('many options wait in one "Choose…" group', () => {
    const list = el('SELECT', { 'data-menu-subject': 'sort' });
    list.options = Array.from({ length: 9 }, (_, i) => ({ value: String(i), text: `S${i}` }));
    list.value = '0';
    const items = subjectItems(findSubject(list, null)!, t, acts);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ label: 'contextMenu.option.choose' });
    expect(items[0].children).toHaveLength(9);
  });

  it('a chip of a group of toggles is the group: its options, the one right-clicked names it', () => {
    const all = el('BUTTON', { 'aria-pressed': 'false', 'data-menu-default': '' }, [], 'All');
    const cars = el('BUTTON', { 'aria-pressed': 'true' }, [], 'Vehicles');
    const maps = el('BUTTON', { 'aria-pressed': 'false', 'data-menu-label': 'Maps' }, [el('SPAN', {}, [], '12')], 'Maps 12');
    const group = withAll(el('DIV', { role: 'group', 'data-menu-subject': 'filter', 'aria-label': 'Categories' }, [all, cars, maps]));
    const main = el('MAIN', { 'data-menu-subject': 'background' }, [group]);
    const f = findSubject(maps.children[0], main)!;
    expect(f).toMatchObject({ kind: 'filter', own: false, explicit: true });
    expect(f.el).toBe(group);
    expect(f.part).toBe(maps);
    expect(subjectLabel(f)).toBe('Maps');
    const picked: Fake[] = [];
    const items = subjectItems(f, t, { ...acts, pick: (n) => picked.push(n as Fake) });
    expect(labels(items)).toEqual(['All', '✓ Vehicles', 'Maps', 'contextMenu.option.reset.filter']);
    items[3].onSelect();
    expect(picked).toEqual([all]);
    // Unmarked, a role="group" of toggles is a choice; plain buttons in a group stay buttons.
    const seg = el('BUTTON', { 'aria-pressed': 'true' }, [], 'Mods');
    withAll(el('DIV', { role: 'group' }, [seg]));
    expect(findSubject(seg, null)?.kind).toBe('choice');
    const plain = el('BUTTON', {}, [], 'Save');
    el('DIV', { role: 'group' }, [plain]);
    expect(findSubject(plain, null)?.kind).toBe('button');
  });

  it('a tab is one of its tablist: the other tabs to go to', () => {
    const a = el('BUTTON', { role: 'tab', 'aria-selected': 'true' }, [], 'Workshop');
    const b = el('BUTTON', { role: 'tab', 'aria-selected': 'false' }, [], 'Nexus');
    withAll(el('DIV', { role: 'tablist' }, [a, b]));
    const f = findSubject(b, null)!;
    expect(f.kind).toBe('tab');
    expect(labels(subjectItems(f, t, acts))).toEqual(['✓ Workshop', 'Nexus']);
  });

  it("a card's buttons stay the card's, even inside a group further up", () => {
    const btn = el('BUTTON', { 'aria-pressed': 'false' }, [], 'Star');
    const card = el('DIV', { 'data-menu-subject': 'card' }, [btn]);
    el('DIV', { role: 'group' }, [card]);
    expect(findSubject(btn, null)?.kind).toBe('button');
  });

  it("a pager's buttons are the pager; its items lead only somewhere", () => {
    const next = el('BUTTON', { 'aria-label': 'Next' });
    const nav = el('NAV', { 'data-menu-subject': 'pager', 'data-menu-label': 'Page 1 of 3' }, [next]);
    const f = findSubject(next, null)!;
    expect(f).toMatchObject({ kind: 'pager', el: nav, part: next });
    expect(subjectLabel(f)).toBe('Page 1 of 3');
    const went: number[] = [];
    const first = pagerItems(1, 3, (p) => went.push(p), t, () => undefined);
    expect(labels(first)).toEqual(['contextMenu.pager.next', 'contextMenu.pager.last(3)', 'contextMenu.pager.goTo']);
    first[1].onSelect();
    expect(went).toEqual([3]);
    expect(labels(pagerItems(3, 3, () => undefined, t))).toEqual(['contextMenu.pager.first', 'contextMenu.pager.previous']);
    expect(pagerItems(1, 1, () => undefined, t)).toEqual([]);
    expect(labels(pagerItems(2, 2, () => undefined, t, () => undefined))).not.toContain('contextMenu.pager.goTo');
    expect(parsePage(' 7 ', 10)).toBe(7);
    expect(parsePage('11', 10)).toBeNull();
    expect(parsePage('2.5', 10)).toBeNull();
  });

  it('a line, a figure and a link: copy them, open the link', () => {
    const line = el('DIV', { 'data-menu-subject': 'line', 'data-menu-text': 'ERROR: x' }, [], 'ERROR: x (12:00)');
    expect(subjectItems(findSubject(line, null)!, t, acts).map((i) => i.label)).toEqual(['contextMenu.line.copy']);
    const stat = el('DIV', { 'data-menu-subject': 'stat', 'data-menu-label': 'Mods on' }, [], '214');
    let copied = '';
    subjectItems(findSubject(stat, null)!, t, { ...acts, copy: (s) => (copied = s) })[0].onSelect();
    expect(copied).toBe('214');
    const link = el('A', { href: 'https://steamcommunity.com/x' }, [], 'Workshop page');
    const lf = findSubject(link, null)!;
    expect(lf.kind).toBe('link');
    expect(labels(subjectItems(lf, t, acts))).toEqual(['contextMenu.link.open', 'contextMenu.link.copy']);
  });

  it("what the thing offers joins its own items; the same label is the thing's offer", () => {
    const own = [item('contextMenu.field.paste'), item('contextMenu.field.clearSearch')];
    const clear = item('contextMenu.field.clearSearch', { title: 'mine' });
    const out = withSubjectOffers(own, [clear, item('contextMenu.option.resetAll')]);
    expect(labels(out)).toEqual(['contextMenu.field.paste', 'contextMenu.field.clearSearch', 'contextMenu.option.resetAll']);
    expect(out[1]).toBe(clear);
    expect(out[2].separatorBefore).toBe(true);
  });
});

describe('a list marked around more than its options', () => {
  it('its buttons that do not toggle stay buttons', () => {
    const fav = el('BUTTON', { 'aria-pressed': 'true' }, [], 'Favourites');
    const add = el('BUTTON', { title: 'New list' });
    el('DIV', { 'data-menu-subject': 'choice' }, [fav, el('FORM', {}, [add])]);
    expect(findSubject(fav, null)?.kind).toBe('choice');
    expect(findSubject(add, null)?.kind).toBe('button');
  });
});

describe('a log line', () => {
  it('with the lines around it, and its words without the time and level in front', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `l${i}`);
    expect(linesAround(lines, 0, 2)).toBe('l0\nl1\nl2');
    expect(linesAround(lines, 10, 1)).toBe('l9\nl10\nl11');
    expect(searchTextOfLine('[09-12-26 10:01:02.345] LOG  : General     f:0, t:1733, st:5> Loading mod Foo')).toBe('Loading mod Foo');
    expect(searchTextOfLine('ERROR: General f:1, t:2, st:3> attempted index: x of non-table')).toBe('attempted index: x of non-table');
    expect(searchTextOfLine('x'.repeat(200))).toHaveLength(80);
  });
});

describe('a figure shown big', () => {
  it('is a stat by its text role', () => {
    const n = el('SPAN', {}, [], '1,284');
    n.classList = { contains: (c) => c === 'pz-number' };
    const f = findSubject(n, null)!;
    expect(f.kind).toBe('stat');
    expect(subjectItems(f, t, noop).map((i) => i.label)).toEqual(['contextMenu.stat.copy']);
  });
});
