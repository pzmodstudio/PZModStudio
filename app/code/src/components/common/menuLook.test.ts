import { describe, expect, it } from 'vitest';
import { LOOK_SLOT, LookScope, PLACE_LOOK_SCOPES, lookOwnerFor, lookOwnerKeys, pinLook, withLookAndHelp } from './menuLook';
import { HELP_SLOT } from './menuHelp';
import { FILL_ORDER, MORE_SLOT, Slot, flattenGroups, layoutRadial, ringCount } from './radialRules';
import { SUBJECT_KINDS, SubjectKind, SubjectMenuItem, SubjectNode, combineSubjectMenu, subjectItems } from './menuSubject';
import en from '../../locales/en.json';
import es from '../../locales/es.json';
import de from '../../locales/de.json';
import fr from '../../locales/fr.json';
import ptBR from '../../locales/pt-BR.json';
import ru from '../../locales/ru.json';
import zhCN from '../../locales/zh-CN.json';

type It = SubjectMenuItem & { slot?: Slot; pinned?: boolean; danger?: boolean; children?: It[] };
const item = (label: string, extra: Partial<It> = {}): It => ({ label, onSelect: () => undefined, ...extra });
const help = (): It => item('Help', { slot: HELP_SLOT, pinned: true, separatorBefore: true });
const fold = (children: It[]): It => item('Other…', { children });
const t = (k: string) => k;
const noop = { press: () => undefined, copy: () => undefined, openAppearance: () => undefined, field: { cut: () => undefined, paste: () => undefined, selectAll: () => undefined, clear: () => undefined } };

/** A plain element of a kind, with a little text, so its own items show. */
const node = (kind: SubjectKind): SubjectNode => {
  const tag = kind === 'input' || kind === 'search' ? 'INPUT' : kind === 'link' ? 'A' : kind === 'image' ? 'IMG' : 'DIV';
  const attrs: Record<string, string> = { 'data-menu-subject': kind, 'data-menu-label': `the ${kind}`, href: 'https://example.com', src: 'https://example.com/p.png', alt: 'A picture' };
  return { tagName: tag, parentElement: null, getAttribute: (n) => attrs[n] ?? null, textContent: `the ${kind}`, value: 'typed', querySelectorAll: () => [], querySelector: () => null };
};

/** The menu as the provider builds it: subject's items with the place's, then Look… and Help. */
const plan = (kind: SubjectKind | null, place: It[], places: { window: boolean; screen: boolean }) => {
  const own = kind ? (subjectItems({ kind, el: node(kind), own: false, explicit: true }, t, noop) as It[]) : [];
  const items = own.length > 0 ? combineSubjectMenu(own, place, kind!, t, 'Place') : place;
  const owner = lookOwnerFor(kind, places);
  const keys = lookOwnerKeys(owner);
  const fallback = item(keys.label, { title: keys.title, lookScope: owner });
  return { items, out: withLookAndHelp(items, fallback, help(), fold) };
};

/** One Look at NE and Help at NW on the first ring, both last in the list, two rings kept, nothing lost. */
const check = (items: It[], out: It[], what: string) => {
  const ring = layoutRadial(out);
  expect(ring.slots[LOOK_SLOT]?.lookScope, `${what}: Look at NE`).toBeTruthy();
  expect(ring.slots[HELP_SLOT]?.label, `${what}: Help at NW`).toBe('Help');
  const list = flattenGroups(out);
  expect(list[list.length - 1].label, what).toBe('Help');
  expect(list[list.length - 2].lookScope, what).toBeTruthy();
  expect(list[list.length - 2].separatorBefore, what).toBe(true);
  expect(list[list.length - 1].separatorBefore, what).toBe(false);
  expect(out.filter((i) => i.pinned && i.slot === LOOK_SLOT), what).toHaveLength(1);
  expect(ringCount(out), what).toBeLessThanOrEqual(Math.max(2, ringCount(items)));
  const had = flattenGroups(items).map((i) => i.label);
  const has = list.map((i) => i.label);
  for (const l of had) expect(has, `${what}: ${l} kept`).toContain(l);
};

describe('Look… in every right-click menu', () => {
  it('has a fixed slot of its own: NE, not Help, More, the remove corner or the default flick', () => {
    expect(LOOK_SLOT).toBe('NE');
    expect(LOOK_SLOT).not.toBe(HELP_SLOT);
    expect(LOOK_SLOT).not.toBe(MORE_SLOT);
    expect(['N', 'SE']).not.toContain(LOOK_SLOT);
    expect(FILL_ORDER).toContain(LOOK_SLOT);
  });

  it('opens the closest owner when the thing has no look of its own', () => {
    for (const kind of [null, ...SUBJECT_KINDS] as (SubjectKind | null)[]) {
      const inWin = lookOwnerFor(kind, { window: true, screen: true });
      const inScreen = lookOwnerFor(kind, { window: false, screen: true });
      const alone = lookOwnerFor(kind, { window: false, screen: false });
      if (kind === 'button') expect([inWin, inScreen, alone]).toEqual(['buttons', 'buttons', 'buttons']);
      else if (kind && ['input', 'search', 'filter', 'sort', 'choice', 'pager', 'tab'].includes(kind)) expect([inWin, inScreen, alone]).toEqual(['controls', 'controls', 'controls']);
      else if (kind && ['line', 'stat', 'link'].includes(kind)) expect([inWin, inScreen, alone]).toEqual(['text', 'text', 'text']);
      else expect([inWin, inScreen, alone], String(kind)).toEqual(['window', 'screen', 'app']);
    }
  });

  it('every owner says, in all seven languages, whose look it changes', () => {
    const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
    for (const owner of ['window', 'screen', 'buttons', 'controls', 'text', 'app'] as const) {
      const keys = lookOwnerKeys(owner);
      for (const [lang, file] of Object.entries({ en, es, de, fr, ptBR, ru, zhCN })) {
        expect(typeof get(file, keys.label), `${lang} ${keys.label}`).toBe('string');
        expect(typeof get(file, keys.title), `${lang} ${keys.title}`).toBe('string');
      }
    }
  });

  const screenPlace = [item('Look…', { slot: 'N', lookScope: 'screen' }), item('Move to the bar', { slot: 'W' })];
  const windowPlace = [item('Look…', { slot: 'N', lookScope: 'window' }), item('Maximise'), item('Minimise', { slot: 'S' }), item('Close', { slot: 'SE', danger: true })];
  const cardPlace = [item('See its mods'), item('Open in a window'), item('Share'), item('Rename'), item('Pin'), item('Delete', { danger: true, slot: 'SE', separatorBefore: true })];

  it('is in every subject kind\'s menu, with a place that has a look, one without, and none', () => {
    for (const kind of [null, ...SUBJECT_KINDS] as (SubjectKind | null)[]) {
      for (const [name, place, places] of [
        ['screen', screenPlace, { window: false, screen: true }],
        ['window', windowPlace, { window: true, screen: false }],
        ['profile card', cardPlace, { window: false, screen: true }],
        ['nothing', [], { window: false, screen: false }],
      ] as const) {
        const { items, out } = plan(kind, [...place], places);
        if (items.length === 0 && !kind) continue;
        check(items, out, `${kind ?? 'own menu'} in ${name}`);
      }
    }
  });

  it('the profile card ring (its own menu, no look item) gets "Look of this screen…" at NE', () => {
    const { out } = plan(null, cardPlace, { window: false, screen: true });
    const look = layoutRadial(out).slots[LOOK_SLOT]!;
    expect(look).toMatchObject({ label: 'contextMenu.look.screen', title: 'contextMenu.lookFollows.screen', lookScope: 'screen' });
    expect(layoutRadial(out).slots.SE?.label).toBe('Delete');
  });

  it('a place\'s own look moves to NE instead of a second one', () => {
    const out = withLookAndHelp(screenPlace, item('fallback', { lookScope: 'app' }), help(), fold);
    expect(out.map((i) => i.label)).toEqual(['Move to the bar', 'Look…', 'Help']);
    expect(layoutRadial(out).slots[LOOK_SLOT]?.lookScope).toBe('screen');
    expect(flattenGroups(out).some((i) => i.label === 'fallback')).toBe(false);
  });

  it('inside a Hub card, the card\'s own look takes NE before "Look of buttons…"', () => {
    const items = [item('Press it'), item('Look of buttons…', { lookScope: 'buttons' }), item('Look of "Notes"…', { lookScope: 'card' })];
    const p = pinLook(items, null);
    expect(p.look).toMatchObject({ lookScope: 'card', slot: LOOK_SLOT });
    expect(p.items.map((i) => i.label)).toEqual(['Press it', 'Look of buttons…']);
  });

  it('a button keeps "Look of buttons…" at NE; the screen\'s look stays as a plain item', () => {
    const { out } = plan('button', screenPlace, { window: false, screen: true });
    expect(layoutRadial(out).slots[LOOK_SLOT]).toMatchObject({ label: 'contextMenu.subject.buttonLook', lookScope: 'buttons' });
    expect(flattenGroups(out).map((i) => i.label)).toContain('contextMenu.look.screen');
  });

  it('a look waiting in a group (the place folded) comes out to NE', () => {
    const group = item('Place…', { children: [item('A'), item('Look…', { lookScope: 'screen' }), item('B')] });
    const p = pinLook([item('X'), group], null);
    expect(p.look).toMatchObject({ label: 'Look…', slot: LOOK_SLOT, pinned: true });
    expect(p.items[1].children!.map((i) => i.label)).toEqual(['A', 'B']);
    const lone = pinLook([item('X'), item('G', { children: [item('A'), item('Look…', { lookScope: 'window' })] })], null);
    expect(lone.items.map((i) => i.label)).toEqual(['X', 'A']);
  });

  it('keeps two rings from one item to two full rings, folding plain items into "Other…"', () => {
    for (let n = 1; n <= 20; n++) {
      const items = Array.from({ length: n }, (_, i) => item(`m${i}`));
      const out = withLookAndHelp(items, item('Look of the app…', { lookScope: 'app' }), help(), fold);
      check(items, out, `${n} items`);
    }
    const full = Array.from({ length: 15 }, (_, i) => item(`m${i}`));
    const out = withLookAndHelp(full, item('Look', { lookScope: 'app' }), help(), fold);
    expect(out.find((i) => i.label === 'Other…')?.children?.map((c) => c.label)).toEqual(['m12', 'm13', 'm14']);
  });

  it('only a look-only menu still opens: Look and Help', () => {
    const out = withLookAndHelp([item('Look…', { lookScope: 'screen', slot: 'N' })], null, help(), fold);
    expect(out.map((i) => i.label)).toEqual(['Look…', 'Help']);
  });

  it('names a panel by the place it follows (menuSubject), only for the place scopes', () => {
    expect(PLACE_LOOK_SCOPES).toEqual(['screen', 'window', 'card']);
    const module: LookScope = 'module';
    const out = combineSubjectMenu([item('Copy its title')], [item('Look…', { lookScope: module })], 'panel', t);
    expect(out.find((i) => i.lookScope === 'module')?.label).toBe('Look…');
  });
});
