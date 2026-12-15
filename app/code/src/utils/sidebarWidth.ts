import { clampSize, parseStoredSize } from './panelSize';

/** The modules column: icons only when collapsed, else a width the player can drag. */
export const SIDEBAR_KEYS = { collapsed: 'pz_sidebar_collapsed', width: 'pz_sidebar_width' } as const;
export const SIDEBAR_ICONS = 56;
export const SIDEBAR_MIN = 184;
export const SIDEBAR_DEFAULT = 224;
export const SIDEBAR_MAX = 360;
/** Dragged narrower than this, the column folds to its icons. */
export const SIDEBAR_FOLD_AT = 120;
/** Windows narrower than this show only the icons, whatever was kept. */
export const SIDEBAR_NARROW_WINDOW = 760;

export interface SidebarState {
  collapsed: boolean;
  /** The open width, or null for the default. */
  width: number | null;
}

/** The largest open width a window this wide leaves room for (a third of it, never under the minimum). */
export const sidebarMax = (windowWidth: number): number =>
  Number.isFinite(windowWidth) && windowWidth > 0 ? clampSize(Math.floor(windowWidth / 3), SIDEBAR_MIN, SIDEBAR_MAX) : SIDEBAR_MAX;

export const parseSidebarState = (collapsed: string | null | undefined, width: string | null | undefined): SidebarState => ({
  collapsed: collapsed === 'true',
  width: parseStoredSize(width, SIDEBAR_MIN, SIDEBAR_MAX),
});

/** Where a drag to `px` leaves the column: folded below the fold line, else open and clamped. */
export const dragSidebar = (px: number, max: number, current: SidebarState): SidebarState => {
  if (!Number.isFinite(px)) return current;
  if (px < SIDEBAR_FOLD_AT) return { ...current, collapsed: true };
  return { collapsed: false, width: Math.round(clampSize(px, SIDEBAR_MIN, max)) };
};

/** The width shown: icons when folded or the window is narrow, else the kept width within the window's limit. */
export const shownSidebarWidth = (state: SidebarState, windowWidth: number): number => {
  if (state.collapsed || windowWidth < SIDEBAR_NARROW_WINDOW) return SIDEBAR_ICONS;
  return clampSize(state.width ?? SIDEBAR_DEFAULT, SIDEBAR_MIN, sidebarMax(windowWidth));
};
