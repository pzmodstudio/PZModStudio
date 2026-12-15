import { ModGroup, STUDIO_LINK_MOD_ID } from '../types';
import type { Slot } from '../components/common/radialRules';
import { isStudioGroup } from './studioMods';

/**
 * The Mod List's selection: one mod (its detail on the right) or one of the player's groups (the
 * group panel), never both.
 */
export interface ListSelection {
  mod: string | null;
  group: string | null;
}

export const NO_SELECTION: ListSelection = { mod: null, group: null };

/** A mod row picked: its detail replaces the group panel. */
export const selectMod = (id: string | null): ListSelection => ({ mod: id, group: null });

/** A group heading clicked: the group panel replaces the mod detail. */
export const selectGroup = (name: string): ListSelection => ({ mod: null, group: name });

/** The group still selected after the groups changed (renamed, deleted, another profile): null when it is gone. */
export const groupStillThere = (name: string | null, groups: Pick<ModGroup, 'name'>[]): string | null =>
  name !== null && groups.some((g) => g.name === name) ? name : null;

/** The accent colours a group may have (mod_meta::GROUP_COLORS), each with the classes it is drawn with. */
export const GROUP_COLORS: Record<string, { swatch: string; edge: string; tag: string; hex: string }> = {
  emerald: { swatch: 'bg-emerald-400', edge: 'border-l-emerald-400', tag: 'bg-emerald-900/50 text-emerald-200 border-emerald-700/50', hex: '#34d399' },
  sky: { swatch: 'bg-sky-400', edge: 'border-l-sky-400', tag: 'bg-sky-900/50 text-sky-200 border-sky-700/50', hex: '#38bdf8' },
  violet: { swatch: 'bg-violet-400', edge: 'border-l-violet-400', tag: 'bg-violet-900/50 text-violet-200 border-violet-700/50', hex: '#a78bfa' },
  amber: { swatch: 'bg-amber-400', edge: 'border-l-amber-400', tag: 'bg-amber-900/50 text-amber-200 border-amber-700/50', hex: '#fbbf24' },
  rose: { swatch: 'bg-rose-400', edge: 'border-l-rose-400', tag: 'bg-rose-900/50 text-rose-200 border-rose-700/50', hex: '#fb7185' },
  slate: { swatch: 'bg-slate-400', edge: 'border-l-slate-400', tag: 'bg-slate-800/70 text-slate-200 border-slate-600/60', hex: '#94a3b8' },
};
export const GROUP_COLOR_KEYS = Object.keys(GROUP_COLORS);

/** The classes of a group's tag on a mod row (its colour, else the usual violet). */
export const groupTagClass = (color: string | null | undefined): string =>
  (color && GROUP_COLORS[color]?.tag) || 'bg-violet-900/50 text-violet-200 border-violet-700/50';

/** The group's members as mods of the list, in load order (the list's order); ids not in the list left out. */
export const groupMembers = <M extends { mod_id: string }>(group: Pick<ModGroup, 'mods'>, mods: M[]): M[] => {
  const ids = new Set(group.mods.map((id) => id.trim().replace(/^\\/, '')));
  return mods.filter((m) => ids.has(m.mod_id));
};

export type GroupAction = 'editNote' | 'rename' | 'delete' | 'hide' | 'show' | 'allOn' | 'allOff' | 'addImage' | 'changeImage' | 'removeImage' | 'color';

/**
 * What the group panel offers for a group: only what does something. The Studio's own group is
 * only hidden or shown and switched on or off; "All on" when one is off, "All off" when one that
 * can go off is on (the Link stays on).
 */
export const groupActions = (group: ModGroup, members: { mod_id: string; enabled: boolean }[]): GroupAction[] => {
  const studio = isStudioGroup(group);
  const out: GroupAction[] = [];
  if (!studio) out.push('editNote', 'rename');
  out.push(group.hidden ? 'show' : 'hide');
  if (members.some((m) => !m.enabled)) out.push('allOn');
  if (members.some((m) => m.enabled && m.mod_id !== STUDIO_LINK_MOD_ID)) out.push('allOff');
  if (!studio) {
    out.push(group.image ? 'changeImage' : 'addImage');
    if (group.image) out.push('removeImage');
    out.push('color', 'delete');
  }
  return out;
};

/** What a group heading's menu offers: the panel's actions with opening and folding first. */
export type GroupMenuAction = GroupAction | 'open' | 'fold' | 'unfold';

/**
 * The heading's right-click menu, from the same list the panel shows (so the two cannot drift):
 * open in the panel, fold or unfold, then every panel action that does something.
 */
export const groupMenuActions = (group: ModGroup, members: { mod_id: string; enabled: boolean }[], open: boolean): GroupMenuAction[] => [
  'open',
  open ? 'fold' : 'unfold',
  ...groupActions(group, members),
];

/** One entry of the heading's menu: an action, or a group of them ("On / off…", "Colour…" holds the swatches). */
export interface GroupMenuEntry {
  action: GroupMenuAction | 'onOff';
  slot?: Slot;
  danger?: boolean;
  separatorBefore?: boolean;
  /** For `onOff`: the two it opens. */
  children?: GroupMenuAction[];
}

/**
 * Where each action sits on the ring, the same conventions as a mod row: open at N, on/off at S,
 * delete at SE (danger), folding at E, renaming at W, the colour at NE (NW is every menu's Help); the note and the rest
 * (hide/show, the picture) fill what is left and "More…" (SW) holds what does not fit, so the menu
 * takes two rings at most (the colour's swatches and "On / off…" open rings of their own).
 */
const MENU_SLOTS: Partial<Record<GroupMenuAction, Slot>> = {
  open: 'N',
  fold: 'E',
  unfold: 'E',
  rename: 'W',
  color: 'NE',
  delete: 'SE',
};

/** The heading's menu in list order, with each entry's direction; both "All on" and "All off" go under one "On / off…" at S. */
export const groupMenuPlan = (actions: GroupMenuAction[]): GroupMenuEntry[] => {
  const has = (a: GroupMenuAction) => actions.includes(a);
  const out: GroupMenuEntry[] = [];
  const push = (a: GroupMenuAction, separatorBefore = false) => {
    if (has(a)) out.push({ action: a, ...(MENU_SLOTS[a] ? { slot: MENU_SLOTS[a] } : {}), ...(a === 'delete' ? { danger: true } : {}), ...(separatorBefore ? { separatorBefore } : {}) });
  };
  push('open');
  push('fold');
  push('unfold');
  if (has('allOn') && has('allOff')) out.push({ action: 'onOff', slot: 'S', separatorBefore: true, children: ['allOn', 'allOff'] });
  else if (has('allOn')) out.push({ action: 'allOn', slot: 'S', separatorBefore: true });
  else if (has('allOff')) out.push({ action: 'allOff', slot: 'S', separatorBefore: true });
  const firstEdit = out.length;
  push('rename');
  push('editNote');
  push('color');
  push('addImage');
  push('changeImage');
  push('removeImage');
  push('hide');
  push('show');
  if (out.length > firstEdit) out[firstEdit] = { ...out[firstEdit], separatorBefore: true };
  push('delete', true);
  return out;
};

/** What a click on a heading does: a player's group is selected by a click and folded by a double-click; any other heading folds on a click. */
export type HeaderClick = 'select' | 'toggle' | 'none';

/**
 * `kind` the heading's (`mine`: one of the player's groups), `event` the browser's (`click` with its
 * `detail`, the click count, or `dblclick`). The second click of a double-click does nothing, so the
 * group is selected once and folded once, never twice. Only the main button acts (`button`, the
 * event's): a right or middle press is the menu's or nothing, never a selection or a fold.
 */
export const headerClick = (kind: 'mine' | 'other', event: 'click' | 'dblclick', detail = 1, button = 0): HeaderClick => {
  if (button !== 0) return 'none';
  if (kind === 'other') return event === 'click' && detail <= 1 ? 'toggle' : 'none';
  if (event === 'dblclick') return 'toggle';
  return detail <= 1 ? 'select' : 'none';
};

/** What a key does on a focused heading. */
export type HeaderKey = 'select' | 'toggle' | 'fold' | 'unfold' | 'menu' | null;

/** Enter selects (folds a heading that is not a group of the player's), Space folds or unfolds, Left folds, Right unfolds, the menu key or Shift+F10 opens the menu. */
export const headerKey = (kind: 'mine' | 'other', key: string, shift = false): HeaderKey => {
  if (key === 'Enter') return kind === 'mine' ? 'select' : 'toggle';
  if (key === ' ' || key === 'Spacebar') return 'toggle';
  if (key === 'ArrowLeft') return 'fold';
  if (key === 'ArrowRight') return 'unfold';
  if (kind === 'mine' && (key === 'ContextMenu' || (shift && key === 'F10'))) return 'menu';
  return null;
};

/** The colours the menu offers: every swatch but the one the group has, and "No colour" when it has one. */
export const colorChoices = (current: string | null | undefined): (string | null)[] => {
  const has = !!current && current in GROUP_COLORS;
  return [...GROUP_COLOR_KEYS.filter((k) => k !== current), ...(has ? [null] : [])];
};

/**
 * The folded heading to open so a picked mod's row shows in the list: the group it was picked
 * from when that one is folded; else none when another of its headings is open; else its first.
 * `keys` are the headings the mod is listed under.
 */
export const headingToUnfold = (keys: string[], collapsed: ReadonlySet<string>, from?: string | null): string | null => {
  if (keys.length === 0) return null;
  if (from && keys.includes(from) && collapsed.has(from)) return from;
  if (keys.some((k) => !collapsed.has(k))) return null;
  return keys[0];
};
