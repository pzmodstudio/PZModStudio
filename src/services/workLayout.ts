import { Effective, LayoutSpec, captureSpec, chooseLayout, effectiveLayout, nextLayout, removeOwnLayout, resolveLayout, saveOwnLayout, updateOwnLayout } from '../utils/workLayouts';
import { copySplit, forgetLayout } from '../utils/moduleSplit';
import { getLayoutProfile, getWorkLayouts, saveWorkLayouts, setLayoutProfile, useLayoutId, useLayoutProfile, useWorkLayouts } from './layoutStore';
import { getTaskbarSettings, useTaskbarSettings } from './taskbar';
import { getSidebarState, saveSidebarState, useSidebarWidth } from '../hooks/useSidebarWidth';
import { getSidebarModules, saveSidebarModules } from '../hooks/useSidebarModules';
import { DEFAULT_SIDEBAR_MODULES, lookImages, screenImages, setView } from '../utils/sidebarModules';
import { TauriService } from './tauri';
import type { ColumnView } from '../utils/workLayouts';

const layouts = { get: getWorkLayouts, set: saveWorkLayouts };
export { getLayoutProfile, getWorkLayouts, saveWorkLayouts, setLayoutProfile, useLayoutId, useLayoutProfile, useWorkLayouts };
const profileNow = () => getLayoutProfile();

export const pickLayout = (id: string) => layouts.set(chooseLayout(layouts.get(), id, profileNow()));
export const cycleLayout = () => pickLayout(nextLayout(layouts.get(), resolveLayout(layouts.get(), profileNow())));

/** What the screen shows now: the column's shape, the bar and, for an own layout, the view. */
export const useEffectiveLayout = (): Effective & { id: string } => {
  const s = useWorkLayouts();
  const id = resolveLayout(s, useLayoutProfile());
  const taskbar = useTaskbarSettings();
  const { state } = useSidebarWidth();
  return { id, ...effectiveLayout(s, id, { collapsed: state.collapsed, taskbar }) };
};

export const currentSpec = (): LayoutSpec => {
  const s = layouts.get();
  const m = getSidebarModules();
  const e = effectiveLayout(s, resolveLayout(s, profileNow()), { collapsed: getSidebarState().collapsed, taskbar: getTaskbarSettings() });
  return captureSpec(e, m.view, m.cols);
};

/** Keeps the screen as a layout of the player's own; it starts with the modules where they are now. */
export const saveCurrentAs = (name: string) => {
  const from = resolveLayout(layouts.get(), profileNow());
  const out = saveOwnLayout(layouts.get(), name, currentSpec(), profileNow());
  layouts.set(out.state);
  saveSidebarModules(copySplit(getSidebarModules(), from, out.id));
};

/** Removes a layout of the player's own with the modules it had moved to the bar. */
export const removeLayout = (id: string) => {
  layouts.set(removeOwnLayout(layouts.get(), id));
  saveSidebarModules(forgetLayout(getSidebarModules(), id));
};

/** A change made on screen while an own layout is in use goes into that layout. */
export const patchOwnLayout = (id: string, patch: Partial<LayoutSpec>) => layouts.set(updateOwnLayout(layouts.get(), id, patch));

const activeId = () => resolveLayout(layouts.get(), profileNow());

/** Folds the column to icons or opens it: into the own layout in use, else the column's kept state. */
export const setColumnFolded = (folded: boolean) => {
  const id = activeId();
  if (id.startsWith('own:')) patchOwnLayout(id, { column: folded ? 'icons' : 'full' });
  else saveSidebarState({ ...getSidebarState(), collapsed: folded });
};

/** List, icons only, grid (2 or 3 a row) or banner. */
export const chooseColumnView = (view: ColumnView | 'icons', cols?: 2 | 3) => {
  if (view === 'icons') return setColumnFolded(true);
  const id = activeId();
  const m = getSidebarModules();
  if (id.startsWith('own:')) return patchOwnLayout(id, { column: 'full', view, cols: cols ?? m.cols });
  saveSidebarModules(setView(m, view, cols));
  if (getSidebarState().collapsed) saveSidebarState({ ...getSidebarState(), collapsed: false });
};

/** Every module back to how the app ships it; their pictures leave the tiles folder. */
export const resetModules = () => {
  for (const id of lookImages(getSidebarModules())) void TauriService.moduleTileClear(id);
  for (const id of screenImages(getSidebarModules())) void TauriService.lookImageClear('screens', id);
  saveSidebarModules(DEFAULT_SIDEBAR_MODULES);
};
