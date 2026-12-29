import {
  AppWindow, Archive, ArrowUpDown, BookOpen, Check, ChevronsDown, ChevronsUp, CircleSlash, Copy, Eye, EyeOff, FoldVertical, FolderOpen, FolderX, ImageOff, ImagePlus,
  ListOrdered, ListPlus, PackagePlus, Palette, PanelRight, Pencil, Search, Star, StarOff, Stethoscope, StickyNote, Tags, ToggleRight, Trash2, UnfoldVertical, UserMinus, Users, X,
} from 'lucide-react';
import { MenuItem, menuGroup } from '../common/ContextMenu';
import { ModGroup, ModInfo, ModMeta, STUDIO_LINK_MOD_ID } from '../../types';
import { GroupMenuAction, GroupMenuEntry, colorChoices, groupMembers, groupMenuActions, groupMenuPlan } from '../../utils/groupPanel';
import { hiddenWithGroups, isStudioMod } from '../../utils/studioMods';
import type { RowKeep } from './useRowKeep';

type T = (key: string, opts?: Record<string, unknown>) => string;

export interface ModMenuState {
  mods: ModInfo[];
  meta: Pick<ModMeta, 'notes' | 'groups' | 'hidden_mods'>;
  hiddenIds: Set<string>;
  activeProfile: { name: string } | null;
  inActiveProfile: Set<string>;
  simple: boolean;
  canBrowse: boolean;
  canSearch: boolean;
  rootOf: (modId: string) => string | undefined;
  isFavorite: (mod: ModInfo) => boolean;
  keep: Pick<RowKeep, 'groupItems' | 'listItems' | 'profileItems'>;
  pin: (mod: ModInfo) => MenuItem;
  shared: (mod: ModInfo, o: { toggleBlocked: boolean; noFavorite: boolean }) => MenuItem[];
}

export interface ModMenuActions {
  toggle: (modId: string) => void;
  openWindow: (modId: string, name: string) => void;
  searchBrowser: (text: string) => void;
  openBrowser: (workshopId: string) => void;
  diagnose: (mod: ModInfo) => void;
  openFolder: (mod: ModInfo) => void;
  toggleFavorite: (mod: ModInfo) => void;
  toTop: (index: number) => void;
  toBottom: (index: number) => void;
  rules: (mod: ModInfo) => void;
  setInProfile: (mod: ModInfo, inside: boolean) => void;
  setHidden: (list: ModInfo[], hidden: boolean) => void;
  editNote: (mod: ModInfo) => void;
  keepVersion: (mod: ModInfo) => void;
  keptVersions: (mod: ModInfo) => void;
  copyId: (modId: string) => void;
  removeLocal: (mod: ModInfo) => void;
  unsubscribe: (list: ModInfo[], items: string[]) => void;
  switchOn: (list: ModInfo[]) => void;
  switchOff: (ids: Set<string>) => void;
  putInProfile: (list: ModInfo[]) => void;
  takeOutOfProfile: (list: ModInfo[]) => void;
  clearPicked: () => void;
}

export interface GroupHeadingState {
  mods: ModInfo[];
  selectedGroup: string | null;
  swatch: (color: string) => MenuItem['icon'];
}

export interface GroupHeadingActions {
  share?: (group: ModGroup) => void;
  addShared?: () => void;
  open: (name: string) => void;
  toggleCollapsed: (key: string) => void;
  setManyOn: (list: ModInfo[], on: boolean) => void;
  rename: (group: ModGroup) => void;
  editNote: (group: ModGroup) => void;
  pickImage: (group: ModGroup) => void;
  removeImage: (group: ModGroup) => void;
  setHidden: (name: string, hidden: boolean) => void;
  remove: (group: ModGroup) => void;
  setColor: (group: ModGroup, color: string | null) => void;
}

const workshopItemOf = (mod: ModInfo): string | null =>
  mod.workshop_id && mod.workshop_id !== '9999999999' && mod.workshop_id !== '0' ? mod.workshop_id : null;

export const hideItem = (t: T, s: Pick<ModMenuState, 'meta'>, a: Pick<ModMenuActions, 'setHidden'>, mod: ModInfo): MenuItem => {
  const own = (s.meta.hidden_mods ?? []).includes(mod.mod_id);
  const byGroups = hiddenWithGroups(s.meta, mod.mod_id);
  if (!own && byGroups.length > 0) {
    return { label: t('modList.hide.show'), icon: Eye, separatorBefore: true, disabled: true, disabledReason: t('modList.hide.withGroup', { name: byGroups.join(', ') }), onSelect: () => undefined };
  }
  return own
    ? { label: t('modList.hide.show'), icon: Eye, separatorBefore: true, title: t('modList.hide.showTitle'), onSelect: () => a.setHidden([mod], false) }
    : { label: t('modList.hide.hide'), icon: EyeOff, separatorBefore: true, title: t('modList.hide.hideTitle'), onSelect: () => a.setHidden([mod], true) };
};

export const unsubscribeItem = (t: T, s: Pick<ModMenuState, 'mods'>, a: Pick<ModMenuActions, 'removeLocal' | 'unsubscribe'>, mod: ModInfo): MenuItem[] => {
  if (isStudioMod(mod.mod_id)) return [];
  const item = workshopItemOf(mod);
  const siblings = item ? s.mods.filter((m) => m.workshop_id === item && m.mod_id !== mod.mod_id) : [];
  if (!item && !mod.not_installed) {
    return [
      {
        label: t('modList.menu.removeLocal'),
        icon: Trash2,
        slot: 'SE',
        danger: true,
        separatorBefore: true,
        disabled: mod.enabled,
        disabledReason: t('modList.menu.removeLocalOn'),
        title: t('modList.menu.removeLocalTitle'),
        onSelect: () => a.removeLocal(mod),
      },
    ];
  }
  return [
    {
      label: t('modList.menu.unsubscribe'),
      icon: Trash2,
      slot: 'SE',
      danger: true,
      separatorBefore: true,
      disabled: !item,
      disabledReason: t('modList.menu.notWorkshop'),
      title: siblings.length > 0
        ? t('modList.menu.unsubscribeWithTitle', { count: siblings.length, mods: siblings.map((m) => m.name).join(', ') })
        : t('modList.menu.unsubscribeTitle'),
      onSelect: () => {
        if (item) a.unsubscribe(s.mods.filter((m) => m.workshop_id === item), [item]);
      },
    },
  ];
};

export const modRowMenu = (t: T, s: ModMenuState, a: ModMenuActions, mod: ModInfo, index: number): MenuItem[] => {
  const studio = isStudioMod(mod.mod_id);
  const linkStaysOn = mod.mod_id === STUDIO_LINK_MOD_ID && !!s.activeProfile && mod.enabled;
  const root = s.rootOf(mod.mod_id);
  const fav = !studio && s.isFavorite(mod);
  const inProfile = s.inActiveProfile.has(mod.mod_id);
  return [
    {
      label: mod.enabled ? t('modList.menu.switchOff') : t('modList.menu.switchOn'),
      icon: mod.enabled ? EyeOff : Check,
      tone: 'good',
      slot: 'S',
      onSelect: () => a.toggle(mod.mod_id),
      ...(linkStaysOn ? { disabled: true, disabledReason: t('modList.menu.linkAlwaysOn') } : {}),
    },
    { label: t('windows.openInWindow'), icon: AppWindow, slot: 'NE', onSelect: () => a.openWindow(mod.mod_id, mod.name) },
    !mod.workshop_id && mod.not_installed
      ? {
          label: t('modList.menu.searchBrowser'),
          icon: Search,
          slot: 'N',
          separatorBefore: true,
          onSelect: () => a.searchBrowser(mod.name || mod.mod_id),
          disabled: !s.canSearch,
          disabledReason: t('modList.menu.notWorkshop'),
        }
      : {
          label: t('modList.menu.openBrowser'),
          icon: BookOpen,
          slot: 'N',
          separatorBefore: true,
          onSelect: () => {
            if (mod.workshop_id) a.openBrowser(mod.workshop_id);
          },
          disabled: !mod.workshop_id || !s.canBrowse,
          disabledReason: t('modList.menu.notWorkshop'),
        },
    { label: t('modDiagnosis.menu'), icon: Stethoscope, title: t('modDiagnosis.menuTitle'), onSelect: () => a.diagnose(mod) },
    {
      label: t('modList.menu.openFolder'),
      icon: FolderOpen,
      slot: 'E',
      onSelect: () => a.openFolder(mod),
      disabled: !root,
      disabledReason: t('modList.menu.noFolder'),
    },
    ...(studio ? [] : [{
      label: fav ? t('dialogs.keep.unfavorite') : t('dialogs.keep.favorite'),
      icon: fav ? StarOff : Star,
      tone: 'fav',
      separatorBefore: true,
      title: fav ? t('dialogs.keep.unfavoriteTitle') : t('dialogs.keep.favoriteTitle'),
      onSelect: () => a.toggleFavorite(mod),
    } as MenuItem]),
    ...menuGroup({ label: t('modList.menu.order'), icon: ArrowUpDown, slot: 'W', separatorBefore: true }, [
      { label: t('modList.menu.toTop'), icon: ChevronsUp, slot: 'N', onSelect: () => a.toTop(index), disabled: index === 0, disabledReason: t('modList.menu.alreadyFirst') },
      { label: t('modList.menu.toBottom'), icon: ChevronsDown, slot: 'S', onSelect: () => a.toBottom(index), disabled: index === s.mods.length - 1, disabledReason: t('modList.menu.alreadyLast') },
      ...(s.simple ? [] : [{ label: t('modList.menu.rules'), icon: ListOrdered, slot: 'E', onSelect: () => a.rules(mod) } as MenuItem]),
    ]),
    ...(studio ? [] : menuGroup({ label: t('modList.menu.groups'), icon: Tags, separatorBefore: true }, s.keep.groupItems([mod]))),
    ...(studio ? [] : menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, s.keep.listItems([mod], false))),
    ...(studio ? [] : menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, [
      ...(s.activeProfile
        ? [{
            label: inProfile
              ? t('modList.menu.removeFromProfile', { name: s.activeProfile.name })
              : t('modList.menu.addToProfile', { name: s.activeProfile.name }),
            icon: inProfile ? FolderX : Check,
            onSelect: () => a.setInProfile(mod, !inProfile),
            disabled: mod.mod_id === STUDIO_LINK_MOD_ID,
            disabledReason: t('modList.menu.linkAlwaysOn'),
          } as MenuItem]
        : []),
      ...s.keep.profileItems([mod]),
    ])),
    hideItem(t, s, a, mod),
    ...(studio ? [] : [{
      label: s.meta.notes[mod.mod_id] ? t('modList.menu.editNote') : t('modList.menu.addNote'),
      icon: StickyNote,
      onSelect: () => a.editNote(mod),
    } as MenuItem]),
    ...(s.simple || studio ? [] : [{
      label: t('modList.menu.keepVersion'),
      icon: Archive,
      separatorBefore: true,
      onSelect: () => a.keepVersion(mod),
      disabled: !root,
      disabledReason: t('modList.menu.noFolder'),
    } as MenuItem]),
    ...(studio ? [] : [{
      label: t('modList.menu.keptVersions'),
      icon: Archive,
      separatorBefore: s.simple,
      onSelect: () => a.keptVersions(mod),
    } as MenuItem]),
    s.pin(mod),
    {
      label: t('modList.menu.copyId'),
      icon: Copy,
      separatorBefore: true,
      onSelect: () => a.copyId(mod.mod_id),
    },
    ...unsubscribeItem(t, s, a, mod),
  ];
};

export const detailMenu = (t: T, s: Pick<ModMenuState, 'activeProfile' | 'keep' | 'shared'>, mod: ModInfo): MenuItem[] => [
  ...s.shared(mod, { toggleBlocked: mod.mod_id === STUDIO_LINK_MOD_ID && !!s.activeProfile && mod.enabled, noFavorite: isStudioMod(mod.mod_id) }),
  ...menuGroup({ label: t('modList.menu.groups'), icon: Tags, separatorBefore: true }, s.keep.groupItems([mod])),
  ...menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, s.keep.listItems([mod], false)),
  ...menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, s.keep.profileItems([mod])),
];

export const pickedMenu = (t: T, s: ModMenuState, a: ModMenuActions, list: ModInfo[]): MenuItem[] => {
  const ids = new Set(list.map((m) => m.mod_id));
  const off = list.filter((m) => !m.enabled);
  const on = list.filter((m) => m.enabled && !(s.activeProfile && m.mod_id === STUDIO_LINK_MOD_ID));
  const items = [...new Set(list.filter((m) => !isStudioMod(m.mod_id)).map(workshopItemOf).filter((w): w is string => !!w))];
  const out: MenuItem[] = [
    {
      label: t('modList.picked.switchOn', { count: off.length }),
      icon: Check,
      slot: 'N',
      disabled: off.length === 0,
      disabledReason: t('modList.picked.allOn'),
      onSelect: () => a.switchOn(off),
    },
    {
      label: t('modList.picked.switchOff', { count: on.length }),
      icon: EyeOff,
      slot: 'S',
      disabled: on.length === 0,
      disabledReason: t('modList.picked.allOff'),
      onSelect: () => a.switchOff(ids),
    },
  ];
  const toHide = list.filter((m) => !s.hiddenIds.has(m.mod_id));
  const toShow = list.filter((m) => (s.meta.hidden_mods ?? []).includes(m.mod_id));
  if (toHide.length > 0) out.push({ label: t('modList.hide.hideMany', { count: toHide.length }), icon: EyeOff, separatorBefore: true, onSelect: () => a.setHidden(toHide, true) });
  if (toShow.length > 0) out.push({ label: t('modList.hide.showMany', { count: toShow.length }), icon: Eye, separatorBefore: toHide.length === 0, onSelect: () => a.setHidden(toShow, false) });
  const profileHere: MenuItem[] = [];
  if (s.activeProfile) {
    const outside = list.filter((m) => !s.inActiveProfile.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID);
    const inside = list.filter((m) => s.inActiveProfile.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID);
    if (outside.length > 0) {
      profileHere.push({
        label: t('modList.picked.addToProfile', { count: outside.length, name: s.activeProfile.name }),
        icon: PackagePlus,
        onSelect: () => a.putInProfile(outside),
      });
    }
    if (inside.length > 0) {
      profileHere.push({
        label: t('modList.picked.removeFromProfile', { count: inside.length, name: s.activeProfile.name }),
        icon: UserMinus,
        onSelect: () => a.takeOutOfProfile(inside),
      });
    }
  }
  out.push(
    ...menuGroup({ label: t('modList.menu.groups'), icon: Tags, slot: 'W', separatorBefore: true }, s.keep.groupItems(list)),
    ...menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, s.keep.listItems(list, true)),
    ...menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, [...profileHere, ...s.keep.profileItems(list)]),
  );
  out.push({
    label: t('modList.picked.unsubscribe', { count: items.length }),
    icon: Trash2,
    slot: 'SE',
    danger: true,
    separatorBefore: true,
    disabled: items.length === 0,
    disabledReason: t('modList.picked.noneFromWorkshop'),
    onSelect: () => a.unsubscribe(list, items),
  });
  out.push({ label: t('modList.picked.clear'), icon: X, separatorBefore: true, onSelect: a.clearPicked });
  return out;
};

export const groupHeadingMenu = (t: T, s: GroupHeadingState, a: GroupHeadingActions, group: ModGroup, key: string, open: boolean): MenuItem[] => {
  const members = groupMembers(group, s.mods);
  const item = (act: GroupMenuAction): Omit<MenuItem, 'slot' | 'separatorBefore' | 'danger'> => {
    switch (act) {
      case 'open': return { label: t('modList.groupMenu.open'), icon: PanelRight, onSelect: () => a.open(group.name), ...(s.selectedGroup === group.name ? { disabled: true, disabledReason: t('modList.groupMenu.alreadyOpen') } : {}) };
      case 'fold': return { label: t('modList.groupMenu.fold'), icon: FoldVertical, onSelect: () => a.toggleCollapsed(key) };
      case 'unfold': return { label: t('modList.groupMenu.unfold'), icon: UnfoldVertical, onSelect: () => a.toggleCollapsed(key) };
      case 'allOn': return { label: t('modList.groupBy.allOn'), icon: Check, onSelect: () => a.setManyOn(members, true) };
      case 'allOff': return { label: t('modList.groupBy.allOff'), icon: EyeOff, tone: 'good', onSelect: () => a.setManyOn(members, false) };
      case 'rename': return { label: t('modList.groupPanel.rename'), icon: Pencil, onSelect: () => a.rename(group) };
      case 'editNote': return { label: t('modList.groupBy.editNote'), icon: StickyNote, onSelect: () => a.editNote(group) };
      case 'addImage': return { label: t('modList.groupPanel.addImage'), icon: ImagePlus, title: t('modList.groupPanel.imageTitle'), onSelect: () => a.pickImage(group) };
      case 'changeImage': return { label: t('modList.groupPanel.changeImage'), icon: ImagePlus, title: t('modList.groupPanel.imageTitle'), onSelect: () => a.pickImage(group) };
      case 'removeImage': return { label: t('modList.groupPanel.removeImage'), icon: ImageOff, onSelect: () => a.removeImage(group) };
      case 'hide': return { label: t('modList.hide.hideGroup'), icon: EyeOff, title: t('modList.hide.hideGroupTitle'), onSelect: () => a.setHidden(group.name, true) };
      case 'show': return { label: t('modList.hide.showGroup'), icon: Eye, onSelect: () => a.setHidden(group.name, false) };
      case 'delete': return { label: t('modList.groupPanel.delete'), icon: Trash2, title: t('modList.groupPanel.deleteTitle'), onSelect: () => a.remove(group) };
      case 'color': return { label: t('modList.groupMenu.color'), icon: Palette, onSelect: () => undefined };
    }
  };
  const colorItems = (): MenuItem[] =>
    colorChoices(group.color).map((c) => ({
      label: c ? t(`modList.groupPanel.color_${c}`) : t('modList.groupPanel.noColor'),
      icon: c ? s.swatch(c) : CircleSlash,
      onSelect: () => a.setColor(group, c),
    }));
  const entry = (e: GroupMenuEntry): MenuItem[] => {
    const place = { ...(e.slot ? { slot: e.slot } : {}), ...(e.separatorBefore ? { separatorBefore: true } : {}), ...(e.danger ? { danger: true } : {}) };
    if (e.action === 'onOff') return menuGroup({ label: t('modList.groupMenu.onOff'), icon: ToggleRight, ...place }, (e.children ?? []).map((c, n) => ({ ...item(c), slot: n === 0 ? 'N' : 'S' }) as MenuItem));
    if (e.action === 'color') return menuGroup({ ...item('color'), ...place }, colorItems());
    return [{ ...item(e.action), ...place } as MenuItem];
  };
  const entries = groupMenuPlan(groupMenuActions(group, members, open)).flatMap(entry);
  const extra: MenuItem[] = [];
  if (a.share && !group.locked && (group.shared || group.mods.length)) extra.push({ label: t(group.shared ? 'sets.unshare' : 'sets.share'), icon: Users, onSelect: () => a.share?.(group) });
  if (a.addShared) extra.push({ label: t('sets.title'), icon: ListPlus, onSelect: a.addShared });
  entries.splice(1, 0, ...extra);
  return entries;
};
