import type { Slot } from './radialRules';
import { withPinned } from './menuHelp';
import type { SubjectKind } from './menuSubject';

/**
 * "Look…" in every right-click menu on something you can see, always in the same place: the NE
 * direction of the ring's first ring (Help has NW) and, in the list, just before Help after a line.
 *
 * The menu's own look item comes first when it has one (a screen's, a window's, a Hub card's, a
 * module's, the buttons'): it moves to NE. A thing with no look of its own gets the look of the
 * closest owner that has one, named for whose it is: the window it is in, else its screen, else the
 * app's (Settings > Appearance). A control (a field, a list, tabs) opens the app's look; text (a log
 * line, a figure, a link) the kinds of text.
 */

export const LOOK_SLOT: Slot = 'NE';

/** Whose look an item opens. The first three are a place's own (menuSubject names them "Look of this …"). */
export type LookScope = 'screen' | 'window' | 'card' | 'module' | 'buttons' | 'text' | 'controls' | 'app';
export const PLACE_LOOK_SCOPES: LookScope[] = ['screen', 'window', 'card'];

/** Kinds that follow the app's controls look (Settings > Appearance). A button has its own "Look of buttons…". */
const CONTROL_KINDS = new Set<SubjectKind>(['button', 'input', 'search', 'filter', 'sort', 'choice', 'pager', 'tab']);
/** Kinds that are text: their look is the kinds of text. */
const TEXT_KINDS = new Set<SubjectKind>(['line', 'stat', 'link']);

/** The owner whose look a thing with none of its own follows. */
export type LookOwner = Extract<LookScope, 'window' | 'screen' | 'buttons' | 'controls' | 'text' | 'app'>;

/**
 * Whose look "Look…" opens for a thing of `kind` (null: the element whose menu opens, a card or a
 * panel that says nothing more) inside a window and/or a screen that has a look panel.
 */
export const lookOwnerFor = (kind: SubjectKind | null, places: { window: boolean; screen: boolean }): LookOwner => {
  if (kind === 'button') return 'buttons';
  if (kind && CONTROL_KINDS.has(kind)) return 'controls';
  if (kind && TEXT_KINDS.has(kind)) return 'text';
  if (places.window) return 'window';
  if (places.screen) return 'screen';
  return 'app';
};

/** The label and hover line keys of the fallback "Look…" for an owner. */
export const lookOwnerKeys = (owner: LookOwner): { label: string; title: string } => {
  switch (owner) {
    case 'window':
      return { label: 'contextMenu.look.window', title: 'contextMenu.lookFollows.window' };
    case 'screen':
      return { label: 'contextMenu.look.screen', title: 'contextMenu.lookFollows.screen' };
    case 'buttons':
      return { label: 'contextMenu.subject.buttonLook', title: 'contextMenu.subject.buttonLookTitle' };
    default:
      return { label: `contextMenu.lookOf.${owner}`, title: `contextMenu.lookFollows.${owner}` };
  }
};

type Item = { label: string; slot?: Slot; pinned?: boolean; danger?: boolean; separatorBefore?: boolean; lookScope?: LookScope; children?: Item[] };

/**
 * Takes the menu's look item out (the first one with a `lookScope`, on the menu or inside one of
 * its groups; a group left with one item becomes that item), or `fallback` when it has none, and
 * returns it pinned at NE. The other look items stay where they are ("Look of this screen…" beside
 * a button's "Look of buttons…").
 */
export const pinLook = <T extends Item>(items: T[], fallback: T | null): { items: T[]; look: T | null } => {
  const pin = (i: T): T => ({ ...i, slot: LOOK_SLOT, pinned: true, separatorBefore: true });
  const card = items.findIndex((i) => i.lookScope === 'card' && !i.pinned);
  const at = card >= 0 ? card : items.findIndex((i) => !!i.lookScope && !i.pinned);
  if (at >= 0) return { items: items.filter((_, n) => n !== at), look: pin(items[at]) };
  for (let g = 0; g < items.length; g++) {
    const kids = (items[g].children ?? []) as T[];
    const k = kids.findIndex((i) => !!i.lookScope);
    if (k < 0) continue;
    const left = kids.filter((_, n) => n !== k);
    const out = [...items];
    if (left.length === 0) out.splice(g, 1);
    else if (left.length === 1) out[g] = { ...left[0], separatorBefore: items[g].separatorBefore } as T;
    else out[g] = { ...items[g], children: left };
    return { items: out, look: pin(kids[k]) };
  }
  return { items, look: fallback ? pin(fallback) : null };
};

/**
 * The menu with its Look… (NE) and Help (NW) last, after one line: the menu's own look item or
 * `fallback`, then Help; within two rings when it fitted two (menuHelp `withPinned`).
 */
export const withLookAndHelp = <T extends Item>(items: T[], fallback: T | null, help: T, fold: (children: T[]) => T): T[] => {
  const p = pinLook(items, fallback);
  return withPinned(p.items, p.look ? [p.look, { ...help, separatorBefore: false }] : [{ ...help, separatorBefore: true }], fold);
};

/** Asks the window a right-click was in to open its look panel (AppWindow listens on its body). */
export const LOOK_OPEN_EVENT = 'pzms-look-open';
