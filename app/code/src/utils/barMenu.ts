import type React from 'react';
import { Eye, EyeOff, PanelBottom, PanelTop, PowerOff, Settings2, Star, StarOff, SquareTerminal, ToggleLeft, ToggleRight } from 'lucide-react';
import type { MenuItem } from '../components/common/ContextMenu';

type T = (key: string, opts?: Record<string, unknown>) => string;

/** The bar as it is now, for its own right-click menu. */
export interface BarMenuState {
  position: 'top' | 'bottom';
  autoHide: boolean;
  /** The work layout in use fixes the bar on and its hiding (Bar only, Compact). */
  fixed: boolean;
  /** It can be switched off from here: not fixed, and there is a column for the pins to go back to. */
  canTurnOff: boolean;
  /** The active profile's favourites on the bar: shown or not; null when there are none to show. */
  favorites: boolean | null;
  /** Screens of the column that can come to the bar (the column and the bar both in use). */
  screens: { id: string; label: string; icon?: React.ElementType }[];
}

export interface BarMenuActions {
  toBar: (id: string) => void;
  setFavorites: (shown: boolean) => void;
  setPosition: (p: 'top' | 'bottom') => void;
  setAutoHide: (on: boolean) => void;
  turnOff: () => void;
  openSettings: () => void;
}

/**
 * Right-click on the bar (its empty part, or around its buttons): what belongs to the bar, never the
 * column's views. Each item does something: what cannot be done here is left out, not greyed.
 * On the ring: N where it sits, S its hiding, E its settings, W bringing a screen, SE off.
 */
export const barMenu = (t: T, s: BarMenuState, a: BarMenuActions): MenuItem[] => {
  const out: MenuItem[] = [];
  const toBarIcon = s.position === 'top' ? PanelTop : PanelBottom;
  if (s.screens.length === 1) {
    const only = s.screens[0];
    out.push({ label: `${t('nav.custom.toBar')}: ${only.label}`, icon: only.icon ?? toBarIcon, tone: 'look', slot: 'W', onSelect: () => a.toBar(only.id) });
  } else if (s.screens.length > 1) {
    out.push({
      label: t('taskbar.menu.bringScreen'),
      icon: toBarIcon,
      tone: 'look',
      slot: 'W',
      onSelect: () => undefined,
      children: s.screens.map((x) => ({ label: x.label, icon: x.icon, tone: 'look' as const, onSelect: () => a.toBar(x.id) })),
    });
  }
  if (s.favorites !== null) {
    const shown = s.favorites;
    out.push({ label: t(shown ? 'taskbar.menu.hideFavorites' : 'taskbar.menu.showFavorites'), icon: shown ? StarOff : Star, onSelect: () => a.setFavorites(!shown) });
  }
  const top = s.position === 'top';
  out.push({ label: t(top ? 'taskbar.menu.toBottom' : 'taskbar.menu.toTop'), icon: top ? PanelBottom : PanelTop, slot: 'N', separatorBefore: out.length > 0, onSelect: () => a.setPosition(top ? 'bottom' : 'top') });
  if (!s.fixed) {
    out.push({ label: t(s.autoHide ? 'taskbar.menu.keepShown' : 'taskbar.menu.autoHide'), title: t('taskbar.settings.autoHideBlurb'), icon: s.autoHide ? Eye : EyeOff, slot: 'S', onSelect: () => a.setAutoHide(!s.autoHide) });
  }
  out.push({ label: t('taskbar.menu.settings'), icon: Settings2, tone: 'go', slot: 'E', onSelect: a.openSettings });
  if (s.canTurnOff) out.push({ label: t('taskbar.menu.off'), title: t('taskbar.settings.offBlurb'), icon: PowerOff, slot: 'SE', separatorBefore: true, onSelect: a.turnOff });
  return out;
};

/** Simple / Complete and its Dev sub-switch, as menu items (the "⋯" menu when there is no column). */
export interface ModeMenuState {
  mode: 'simple' | 'advanced';
  /** The Dev choice (kept while in Simple, where it is not offered). */
  dev: boolean;
}

export interface ModeMenuActions {
  setMode: (mode: 'simple' | 'advanced') => void;
  setDev: (on: boolean) => void;
}

/**
 * The view switch and, in Complete, Dev beside it: with no column the bar's "⋯" menu is where they
 * live, so neither is ever out of reach.
 */
export const modeMenu = (t: T, s: ModeMenuState, a: ModeMenuActions): MenuItem[] => {
  const simple = s.mode === 'simple';
  const other = simple ? 'advanced' : 'simple';
  const out: MenuItem[] = [
    {
      label: t('nav.viewSwitch', { label: t('simple.mode.label'), current: t(`simple.mode.${s.mode}`), other: t(`simple.mode.${other}`) }),
      icon: simple ? ToggleLeft : ToggleRight,
      separatorBefore: true,
      onSelect: () => a.setMode(other),
    },
  ];
  if (!simple) out.push({ label: t(s.dev ? 'nav.dev.on' : 'nav.dev.off'), title: t('nav.dev.tip'), icon: SquareTerminal, tone: 'good', onSelect: () => a.setDev(!s.dev) });
  return out;
};
