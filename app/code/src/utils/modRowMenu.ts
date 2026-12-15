import { FolderInput, FolderMinus, FolderPlus, ListMinus, ListPlus, Plus, Settings2, Star, StarOff, UserMinus, UserPlus } from 'lucide-react';
import type { MenuItem } from '../components/common/ContextMenu';
import { isStudioGroup } from './studioMods';

type T = (key: string, opts?: Record<string, unknown>) => string;

export interface GroupLike { name: string; mods: string[]; locked?: boolean }
export interface ListLike { id: string; name: string; keys: string[] }
export interface ProfileLike { id: string; name: string; members: string[] }

export interface Holding { id: string; name: string; count: number }

const countIn = (members: string[], ids: string[]) => {
  const set = new Set(members);
  return ids.filter((id) => set.has(id)).length;
};

export const userGroups = <G extends GroupLike>(groups: G[]): G[] => groups.filter((g) => !isStudioGroup(g));

export const groupsHolding = (groups: GroupLike[], ids: string[]): Holding[] =>
  userGroups(groups)
    .map((g) => ({ id: g.name, name: g.name, count: countIn(g.mods, ids) }))
    .filter((h) => h.count > 0);

export const groupsToJoin = (groups: GroupLike[], ids: string[]): GroupLike[] =>
  userGroups(groups).filter((g) => countIn(g.mods, ids) < ids.length);

export const groupsToMoveTo = (groups: GroupLike[], ids: string[]): GroupLike[] => {
  const held = groupsHolding(groups, ids);
  return userGroups(groups).filter((g) => !(held.length === 1 && held[0].id === g.name && held[0].count === ids.length));
};

export const listsHolding = (lists: ListLike[], keys: string[], skip: string): Holding[] =>
  lists
    .filter((l) => l.id !== skip)
    .map((l) => ({ id: l.id, name: l.name, count: countIn(l.keys, keys) }))
    .filter((h) => h.count > 0);

export const otherProfiles = (profiles: ProfileLike[], activeId: string | null): ProfileLike[] =>
  profiles.filter((p) => p.id !== activeId);

export const profilesHolding = (profiles: ProfileLike[], ids: string[], activeId: string | null): Holding[] =>
  otherProfiles(profiles, activeId)
    .map((p) => ({ id: p.id, name: p.name, count: countIn(p.members, ids) }))
    .filter((h) => h.count > 0);

export const profilesToJoin = (profiles: ProfileLike[], ids: string[], activeId: string | null): ProfileLike[] =>
  otherProfiles(profiles, activeId).filter((p) => countIn(p.members, ids) < ids.length);

export interface GroupActs {
  add: () => void;
  move: () => void;
  remove: (name: string) => void;
  create: () => void;
  manage?: () => void;
}

export const groupMenuItems = (t: T, groups: GroupLike[], ids: string[], a: GroupActs): MenuItem[] => {
  const several = ids.length > 1;
  const mine = userGroups(groups);
  const held = groupsHolding(groups, ids);
  const out: MenuItem[] = [
    {
      label: t('modList.rowMenu.addToGroup'),
      icon: FolderPlus,
      onSelect: a.add,
      disabled: groupsToJoin(groups, ids).length === 0,
      disabledReason: mine.length === 0 ? t('modList.rowMenu.noGroups') : t('modList.rowMenu.inEveryGroup'),
    },
  ];
  if (held.length > 0) {
    out.push({
      label: t('modList.rowMenu.moveToGroup'),
      icon: FolderInput,
      onSelect: a.move,
      disabled: groupsToMoveTo(groups, ids).length === 0,
      disabledReason: t('modList.rowMenu.noOtherGroup'),
    });
  }
  for (const h of held) {
    out.push({
      label: several ? t('modList.rowMenu.removeFromGroupSome', { name: h.name, count: h.count }) : t('modList.rowMenu.removeFromGroup', { name: h.name }),
      icon: FolderMinus,
      onSelect: () => a.remove(h.name),
    });
  }
  out.push({ label: t('modList.rowMenu.newGroup'), icon: Plus, onSelect: a.create });
  if (a.manage) out.push({ label: t('modList.rowMenu.manageGroups'), icon: Settings2, onSelect: a.manage });
  return out;
};

export interface ListActs {
  add: () => void;
  remove: (listId: string) => void;
  star?: { all: boolean; count: number; toggle: () => void };
}

export const listMenuItems = (t: T, held: Holding[], several: boolean, a: ListActs): MenuItem[] => {
  const out: MenuItem[] = [];
  if (a.star) {
    const s = a.star;
    out.push({
      label: s.all ? t('modList.rowMenu.unstarMany', { count: s.count }) : t('modList.rowMenu.starMany', { count: s.count }),
      icon: s.all ? StarOff : Star,
      tone: 'fav',
      onSelect: s.toggle,
    });
  }
  out.push({ label: t('dialogs.keep.addToList'), icon: ListPlus, title: t('dialogs.keep.addToListTitle'), onSelect: a.add });
  for (const h of held) {
    out.push({
      label: several ? t('modList.rowMenu.removeFromListSome', { name: h.name, count: h.count }) : t('modList.rowMenu.removeFromList', { name: h.name }),
      icon: ListMinus,
      onSelect: () => a.remove(h.id),
    });
  }
  return out;
};

export interface ProfileActs {
  add: () => void;
  remove: () => void;
}

export const profileMenuItems = (t: T, profiles: ProfileLike[], ids: string[], activeId: string | null, a: ProfileActs): MenuItem[] => {
  const others = otherProfiles(profiles, activeId);
  const out: MenuItem[] = [
    {
      label: t('modList.rowMenu.addToOtherProfile'),
      icon: UserPlus,
      title: t('dialogs.keep.addToProfileTitle'),
      onSelect: a.add,
      disabled: ids.length === 0 || profilesToJoin(profiles, ids, activeId).length === 0,
      disabledReason: others.length === 0 ? t('modList.rowMenu.noOtherProfile') : t('modList.rowMenu.inEveryProfile'),
    },
  ];
  if (profilesHolding(profiles, ids, activeId).length > 0) {
    out.push({ label: t('modList.rowMenu.removeFromOtherProfile'), icon: UserMinus, onSelect: a.remove });
  }
  return out;
};
