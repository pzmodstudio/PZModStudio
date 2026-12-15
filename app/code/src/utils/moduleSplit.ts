import type { ActiveTab } from '../types';
import type { UiMode } from './uiMode';
import type { PinsState } from './pins';
import { ALL_MODULES, SidebarModules, isHidden, modeOrder, moveModule, setHidden } from './sidebarModules';

/** Each module lives in one place: the column, or the bar beside the layouts button. Kept per work layout. */
export const barList = (s: SidebarModules, layout: string): string[] => s.bar[layout] ?? [];
export const inBar = (s: SidebarModules, layout: string, id: string): boolean => barList(s, layout).includes(id);

const withBar = (s: SidebarModules, layout: string, list: string[]): SidebarModules => {
  const bar = { ...s.bar };
  if (list.length) bar[layout] = list;
  else delete bar[layout];
  return { ...s, bar };
};

/** Where this mode's modules go. No bar: all in the column; no column: all in the bar. */
export const splitModules = (s: SidebarModules, mode: UiMode, layout: string, where: { column: boolean; bar: boolean }): { column: string[]; bar: string[] } => {
  const order = modeOrder(s, mode);
  if (!where.column) return { column: [], bar: order };
  if (!where.bar) return { column: order, bar: [] };
  const moved = barList(s, layout).filter((id) => order.includes(id));
  return { column: order.filter((id) => !moved.includes(id)), bar: moved };
};

/** Out of the column into the bar: at its end, or beside `target` (a module already there). */
export const moveToBar = (s: SidebarModules, layout: string, id: string, target?: string, after = false): SidebarModules => {
  const rest = barList(s, layout).filter((x) => x !== id);
  const at = target ? rest.indexOf(target) : -1;
  rest.splice(at < 0 ? rest.length : at + (after ? 1 : 0), 0, id);
  return withBar(s, layout, rest);
};

/** Back to the column, at the place the column's order kept for it. */
export const moveToColumn = (s: SidebarModules, layout: string, id: string): SidebarModules => withBar(s, layout, barList(s, layout).filter((x) => x !== id));

/** One step left or right among `section`, the bar's modules shown beside it. */
export const stepBar = (s: SidebarModules, layout: string, id: string, dir: -1 | 1, section: string[]): SidebarModules => {
  const next = section[section.indexOf(id) + dir];
  return section.includes(id) && next ? moveToBar(s, layout, id, next, dir > 0) : s;
};

/** A drag dropped on `target`: it goes where the target lives, before or after it, shown or hidden like it. */
export const dropModule = (s: SidebarModules, mode: UiMode, layout: string, split: boolean, id: string, target: string, after: boolean): SidebarModules => {
  if (id === target) return s;
  if (!split) return moveModule(s, mode, id, target, after);
  if (inBar(s, layout, target)) return setHidden(moveToBar(s, layout, id, target, after), mode, id, isHidden(s, mode, target));
  return moveModule(moveToColumn(s, layout, id), mode, id, target, after);
};

/** Ctrl+1…9: the column's shown modules first, then the bar's. */
export const numbered = (column: string[], bar: string[]): string[] => [...column, ...bar].slice(0, 9);

/** A layout removed: its split goes with it. */
export const forgetLayout = (s: SidebarModules, layout: string): SidebarModules => withBar(s, layout, []);

/** A layout saved from another: it starts with the same split. */
export const copySplit = (s: SidebarModules, from: string, to: string): SidebarModules => (from === to ? s : withBar(s, to, [...barList(s, from)]));

/**
 * Screens pinned to the bar before each module had one place: each becomes a module moved to the bar
 * in every layout with a column (a layout whose bar is off still shows it in the column); the pin goes.
 */
export const migrateModulePins = (pins: PinsState, s: SidebarModules, layouts: string[]): { pins: PinsState; modules: SidebarModules } | null => {
  const old = pins.pins.filter((p) => p.kind === 'module');
  if (!old.length) return null;
  let modules = s;
  for (const layout of layouts.filter((l) => l !== 'bar'))
    for (const p of old) if (ALL_MODULES.includes(p.id as ActiveTab) && !inBar(modules, layout, p.id)) modules = moveToBar(modules, layout, p.id);
  return { pins: { ...pins, pins: pins.pins.filter((p) => p.kind !== 'module') }, modules };
};
