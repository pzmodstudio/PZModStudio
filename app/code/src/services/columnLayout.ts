import { anyOf, onWindowEvent, stableRead, useLive } from '../hooks/useLive';
import { getSidebarState, subscribeSidebarState } from '../hooks/useSidebarWidth';
import { getSidebarModules, subscribeSidebarModules } from '../hooks/useSidebarModules';
import { getLayoutProfile, getWorkLayouts, subscribeLayoutProfile, subscribeWorkLayouts } from './layoutStore';
import { getTaskbarSettings, subscribeTaskbarSettings } from './taskbar';
import { SIDEBAR_ICONS, shownSidebarWidth } from '../utils/sidebarWidth';
import { splitModules } from '../utils/moduleSplit';
import { tileSizeShows } from '../utils/sidebarModules';
import { UI_MODE_EVENT, readUiMode } from '../utils/uiMode';
import { ColumnShape, ColumnView, effectiveLayout, resolveLayout } from '../utils/workLayouts';

/** The modules column as the screen shows it now: what the column, its look panel and the bar all read. */
export interface ColumnLayout {
  /** The work layout in use. */
  id: string;
  shape: ColumnShape;
  /** Its width in px (the icons rail's when folded or the window is narrow). */
  width: number;
  compact: boolean;
  /** List, Icons only, Grid or Banner, as drawn now. */
  view: ColumnView | 'icons';
  cols: 2 | 3;
  /** There is a column (a layout without one puts every module in the bar). */
  column: boolean;
  /** The bar is on, and where. */
  bar: boolean;
  barPosition: 'top' | 'bottom';
  /** The modules this mode moved to the bar while there is a column. */
  inBar: string[];
}

/** Reads the column from the stores; `win` is the window's width (none outside a browser: a wide one). */
export const columnLayoutNow = (win: number = typeof window === 'undefined' ? 1280 : window.innerWidth): ColumnLayout => {
  const s = getWorkLayouts();
  const id = resolveLayout(s, getLayoutProfile());
  const side = getSidebarState();
  const eff = effectiveLayout(s, id, { collapsed: side.collapsed, taskbar: getTaskbarSettings() });
  const width = eff.column === 'icons' ? SIDEBAR_ICONS : shownSidebarWidth({ collapsed: false, width: side.width }, win);
  const compact = width === SIDEBAR_ICONS;
  const m = getSidebarModules();
  const where = { column: eff.column !== 'none', bar: eff.bar.on };
  const placed = splitModules(m, readUiMode(), id, where);
  return {
    id,
    shape: eff.column,
    width,
    compact,
    view: compact ? 'icons' : (eff.view ?? m.view),
    cols: eff.cols ?? m.cols,
    column: where.column,
    bar: where.bar,
    barPosition: eff.bar.position,
    inBar: where.column ? placed.bar : [],
  };
};

/** Whether a module sits in the bar now (with no column every module does). */
export const isInBar = (c: ColumnLayout, moduleId: string): boolean => !c.column || c.inBar.includes(moduleId);

/** Whether the module's look panel offers its tile size now: only where tiles are drawn (column, Grid or Banner). */
export const tileSizeShowsFor = (c: ColumnLayout, moduleId: string): boolean => tileSizeShows(c.view, isInBar(c, moduleId));

/** Every store and event the column depends on: layouts, profile, width, modules, bar, mode, window size. */
export const subscribeColumnLayout = anyOf(
  subscribeWorkLayouts,
  subscribeLayoutProfile,
  subscribeSidebarState,
  subscribeSidebarModules,
  subscribeTaskbarSettings,
  onWindowEvent(UI_MODE_EVENT),
  onWindowEvent('resize'),
);

const readColumn = stableRead(() => columnLayoutNow());

/** The column as it is now, followed while the component is shown (a panel kept open sees every change). */
export const useColumnLayout = (): ColumnLayout => useLive(subscribeColumnLayout, readColumn);
