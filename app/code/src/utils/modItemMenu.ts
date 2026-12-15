import { AppWindow, BookOpen, Check, Copy, EyeOff, FolderOpen, ListOrdered, Search, Star, StarOff, Stethoscope } from 'lucide-react';
import type { MenuItem } from '../components/common/ContextMenu';
import type { ModItemShape } from './modItem';

type T = (key: string, opts?: Record<string, unknown>) => string;

/** What a list can do for its mods; a missing action leaves its item out (or greyed with why). */
export interface ModItemActions {
  /** Opens the mod in a window of its own (installed), else its Workshop page in a window; left out where it already is in one. */
  openWindow?: (item: ModItemShape) => void;
  /** Switches it in the list's profile; null: this list cannot (the item is greyed with `toggleReason`). */
  toggle?: ((item: ModItemShape) => void) | null;
  toggleReason?: string;
  openWorkshop?: (item: ModItemShape) => void;
  searchWorkshop?: (item: ModItemShape) => void;
  /** Its folder; undefined when the Studio does not know where it lives. */
  openFolder?: (() => void) | undefined;
  diagnosis?: (item: ModItemShape) => void;
  showInModList?: (item: ModItemShape) => void;
  favorite?: { on: boolean; toggle: () => void };
  /** The "Pin to the bar" item from `services/pins` (kept out of here so this stays pure). */
  pin?: MenuItem | null;
  copyId?: (item: ModItemShape) => void;
}

/**
 * The right-click menu of a mod in any list, built like the Mod List's row menu: the same labels,
 * icons and radial directions (S on/off, N its Workshop page, NE its own window, E its folder,
 * W pin; NW is every menu's Help, so diagnosis takes the first free one). The rest fills the free directions in this order, the most used first. What only the Mod List can do (move, notes, groups, rules, unsubscribe) stays there.
 */
export const buildModItemMenu = (t: T, item: ModItemShape, a: ModItemActions): MenuItem[] => {
  const out: MenuItem[] = [];
  if (a.openWindow) {
    const open = a.openWindow;
    out.push({ label: t('windows.openInWindow'), icon: AppWindow, slot: 'NE', onSelect: () => open(item) });
  }
  if (item.installed && a.toggle !== undefined) {
    const on = item.on;
    out.push({
      label: on ? t('modList.menu.switchOff') : t('modList.menu.switchOn'),
      icon: on ? EyeOff : Check,
      tone: 'good',
      slot: 'S',
      onSelect: () => a.toggle?.(item),
      disabled: a.toggle === null,
      ...(a.toggle === null && a.toggleReason ? { disabledReason: a.toggleReason } : {}),
    });
  }
  if (!item.workshopId && !item.installed) {
    out.push({
      label: t('modList.menu.searchBrowser'),
      icon: Search,
      slot: 'N',
      separatorBefore: true,
      onSelect: () => a.searchWorkshop?.(item),
      disabled: !a.searchWorkshop,
      disabledReason: t('modList.menu.notWorkshop'),
    });
  } else {
    out.push({
      label: t('modList.menu.openBrowser'),
      icon: BookOpen,
      slot: 'N',
      separatorBefore: true,
      onSelect: () => a.openWorkshop?.(item),
      disabled: !item.workshopId || !a.openWorkshop,
      disabledReason: t('modList.menu.notWorkshop'),
    });
  }
  if (a.diagnosis) {
    const go = a.diagnosis;
    out.push({ label: t('modDiagnosis.menu'), icon: Stethoscope, title: t('modDiagnosis.menuTitle'), onSelect: () => go(item) });
  }
  if (item.installed) {
    out.push({
      label: t('modList.menu.openFolder'),
      icon: FolderOpen,
      slot: 'E',
      onSelect: () => a.openFolder?.(),
      disabled: !a.openFolder,
      disabledReason: t('modList.menu.noFolder'),
    });
    if (a.showInModList) {
      const go = a.showInModList;
      out.push({ label: t('modItem.showInModList'), icon: ListOrdered, onSelect: () => go(item) });
    }
  }
  if (a.favorite) {
    const f = a.favorite;
    out.push({ label: f.on ? t('dialogs.keep.unfavorite') : t('dialogs.keep.favorite'), icon: f.on ? StarOff : Star, separatorBefore: true, onSelect: f.toggle });
  }
  if (a.pin && item.installed) out.push({ ...a.pin, separatorBefore: !a.favorite });
  if (a.copyId) {
    const copy = a.copyId;
    out.push({ label: t('modList.menu.copyId'), icon: Copy, separatorBefore: true, onSelect: () => copy(item) });
  }
  return out;
};
