import type { MenuItem, MenuSubject } from '../components/common/ContextMenu';

/**
 * Right-click on the empty background of a module screen: what the column offers for that
 * screen (its look first). The column (StudioSidebar) knows the modules and owns the look panel,
 * so it registers what it offers; the screens only ask.
 */
export interface ScreenMenu {
  items: MenuItem[];
  subject?: MenuSubject;
}
type Provider = (tab: string, at: { x: number; y: number }) => ScreenMenu | null;

let provider: Provider | null = null;

/** The column registers here; the returned function takes it back. */
export const setScreenMenuProvider = (p: Provider) => {
  provider = p;
  return () => {
    if (provider === p) provider = null;
  };
};

/** What the background of `tab` offers right now (nothing while the column is not there). */
export const screenMenu = (tab: string, at: { x: number; y: number }): ScreenMenu => provider?.(tab, at) ?? { items: [] };

/**
 * Right-click on the bar at the window's edge (its empty part, or around its buttons): the bar's
 * own menu (utils/barMenu), registered by the column, which knows the screens that can come to it.
 */
let barProvider: (() => MenuItem[]) | null = null;
export const setBarMenuProvider = (p: () => MenuItem[]) => {
  barProvider = p;
  return () => {
    if (barProvider === p) barProvider = null;
  };
};
export const barMenuItems = (): MenuItem[] => barProvider?.() ?? [];

/** The screen's own items first, then a screen's extra ones (the Hub's cards) after a line. */
export const withScreenItems = (screen: MenuItem[], rest: MenuItem[]): MenuItem[] =>
  screen.length === 0 ? rest : [...screen, ...rest.map((i, n) => (n === 0 ? { ...i, separatorBefore: true } : i))];
