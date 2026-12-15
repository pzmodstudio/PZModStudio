import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppInstance, ModInfo, ModMeta, STUDIO_LINK_MOD_ID, profileMembers } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { MenuItem } from '../common/ContextMenu';
import { ChooseDialog } from '../common/ChooseDialog';
import { askText } from '../common/ask';
import { FAVORITES, itemKey, useModLists } from '../../services/modLists';
import { TauriService } from '../../services/tauri';
import { starItemOf } from '../../utils/starred';
import { isStudioMod } from '../../utils/studioMods';
import { addModToProfile, freshProfile } from '../../utils/profiles';
import {
  ListLike, ProfileLike, groupMenuItems, groupsHolding, groupsToJoin, groupsToMoveTo, listMenuItems, listsHolding,
  profileMenuItems, profilesHolding, profilesToJoin,
} from '../../utils/modRowMenu';

type Picking = { kind: 'groupAdd' | 'groupMove' | 'list' | 'profileAdd' | 'profileRemove'; mods: ModInfo[] };

interface RowKeepProps {
  paths: StudioPathsUI;
  profiles: AppInstance[];
  activeProfileId: string | null;
  meta: ModMeta;
  changeMeta: (change: () => Promise<ModMeta>, done?: string) => Promise<boolean>;
  showToast: (message: string, ms?: number) => void;
  onProfilesChanged?: () => void;
  onManageGroups?: (mods: ModInfo[]) => void;
}

export interface RowKeep {
  groupItems: (mods: ModInfo[]) => MenuItem[];
  listItems: (mods: ModInfo[], withStar: boolean) => MenuItem[];
  profileItems: (mods: ModInfo[]) => MenuItem[];
  node: React.ReactNode;
}

export function useRowKeep(p: RowKeepProps): RowKeep {
  const { t } = useTranslation();
  const lists = useModLists(p.paths.user_zomboid_dir);
  const [picking, setPicking] = useState<Picking | null>(null);
  const dir = p.paths.user_zomboid_dir || '';
  const own = (mods: ModInfo[]) => mods.filter((m) => !isStudioMod(m.mod_id));
  const ids = (mods: ModInfo[]) => mods.map((m) => m.mod_id);
  const nameOf = (mods: ModInfo[]) => (mods.length === 1 ? mods[0].name || mods[0].mod_id : t('modList.rowMenu.severalName', { count: mods.length }));
  const listLikes: ListLike[] = lists.lists.map((l) => ({ id: l.id, name: l.name, keys: l.items.map(itemKey) }));
  const profileLikes: ProfileLike[] = p.profiles.map((x) => ({ id: x.id, name: x.name, members: profileMembers(x) }));
  const keysOf = (mods: ModInfo[]) => mods.map((m) => itemKey(starItemOf(m)));

  const joinGroup = (mods: ModInfo[], name: string, leave: string[]) =>
    void p.changeMeta(async () => {
      for (const g of leave) await TauriService.setInModGroup(p.paths, g, ids(mods), false);
      return TauriService.setInModGroup(p.paths, name, ids(mods), true);
    }, leave.length > 0 ? t('modList.rowMenu.movedToGroup', { name }) : t('modList.rowMenu.addedToGroup', { count: mods.length, name }));
  const leaveGroup = (mods: ModInfo[], name: string) =>
    void p.changeMeta(() => TauriService.setInModGroup(p.paths, name, ids(mods), false), t('modList.rowMenu.removedFromGroup', { name }));
  const newGroup = async (mods: ModInfo[]) => {
    const name = (await askText({ title: t('modList.rowMenu.newGroupTitle'), body: t('modList.rowMenu.newGroupBody', { name: nameOf(mods) }), placeholder: t('dialogs.meta.newGroupPlaceholder') }))?.trim();
    if (name) joinGroup(mods, name, []);
  };

  const addToList = async (mods: ModInfo[], listId: string) => {
    const list = lists.lists.find((l) => l.id === listId);
    const have = new Set((list?.items ?? []).map(itemKey));
    const fresh = mods.filter((m) => !have.has(itemKey(starItemOf(m))));
    for (const m of fresh) await lists.addTo(listId, starItemOf(m));
    p.showToast(t('modList.rowMenu.addedToList', { count: fresh.length, name: list?.name ?? t('dialogs.keep.theList') }));
  };
  const leaveList = async (mods: ModInfo[], listId: string) => {
    const list = lists.lists.find((l) => l.id === listId);
    const have = new Set((list?.items ?? []).map(itemKey));
    for (const key of new Set(keysOf(mods))) if (have.has(key)) await lists.removeFrom(listId, key);
    p.showToast(t('modList.rowMenu.removedFromList', { name: list?.name ?? t('dialogs.keep.theList') }));
  };
  const starAll = async (mods: ModInfo[], on: boolean) => {
    const seen = new Set<string>();
    for (const m of mods) {
      const item = starItemOf(m);
      const key = itemKey(item);
      if (seen.has(key) || lists.isFavorite(item) === on) continue;
      seen.add(key);
      await lists.toggleFavorite(item);
    }
    p.showToast(on ? t('modList.rowMenu.starred', { count: mods.length }) : t('modList.rowMenu.unstarred', { count: mods.length }));
  };

  const profileIds = (mods: ModInfo[]) => ids(mods).filter((id) => id !== STUDIO_LINK_MOD_ID);
  const addToProfile = async (mods: ModInfo[], profileId: string) => {
    const profile = p.profiles.find((x) => x.id === profileId);
    if (!profile) return;
    let current = profile;
    for (const id of profileIds(mods)) current = (await addModToProfile(dir, current, id)) ?? current;
    p.onProfilesChanged?.();
    p.showToast(t('modList.rowMenu.inProfile', { name: nameOf(mods), profile: profile.name }));
  };
  const leaveProfile = async (mods: ModInfo[], profileId: string) => {
    const profile = p.profiles.find((x) => x.id === profileId);
    if (!profile) return;
    const leaving = new Set(profileIds(mods));
    try {
      const current = await freshProfile(dir, profile);
      await TauriService.setProfileMembers(dir, profile.id, profileMembers(current).filter((id) => !leaving.has(id)));
      p.onProfilesChanged?.();
      p.showToast(t('modList.rowMenu.outOfProfile', { name: nameOf(mods), profile: profile.name }));
    } catch {
      return;
    }
  };

  const groupItems = (all: ModInfo[]): MenuItem[] => {
    const mods = own(all);
    if (mods.length === 0) return [];
    return groupMenuItems(t, p.meta.groups, ids(mods), {
      add: () => setPicking({ kind: 'groupAdd', mods }),
      move: () => setPicking({ kind: 'groupMove', mods }),
      remove: (name) => leaveGroup(mods, name),
      create: () => void newGroup(mods),
      manage: p.onManageGroups ? () => p.onManageGroups?.(mods) : undefined,
    });
  };
  const listItems = (all: ModInfo[], withStar: boolean): MenuItem[] => {
    const mods = own(all);
    if (mods.length === 0) return [];
    const allStarred = mods.every((m) => lists.isFavorite(starItemOf(m)));
    return listMenuItems(t, listsHolding(listLikes, keysOf(mods), FAVORITES), mods.length > 1, {
      add: () => setPicking({ kind: 'list', mods }),
      remove: (id) => void leaveList(mods, id),
      ...(withStar ? { star: { all: allStarred, count: mods.length, toggle: () => void starAll(mods, !allStarred) } } : {}),
    });
  };
  const profileItems = (all: ModInfo[]): MenuItem[] => {
    const mods = own(all);
    if (mods.length === 0 || p.profiles.length === 0) return [];
    return profileMenuItems(t, profileLikes, profileIds(mods), p.activeProfileId, {
      add: () => setPicking({ kind: 'profileAdd', mods }),
      remove: () => setPicking({ kind: 'profileRemove', mods }),
    });
  };

  const close = () => setPicking(null);
  const pick = (run: (mods: ModInfo[], id: string) => unknown) => (id: string) => {
    const mods = picking?.mods ?? [];
    close();
    void run(mods, id);
  };
  const dialog = (): React.ReactNode => {
    if (!picking) return null;
    const { kind, mods } = picking;
    const name = nameOf(mods);
    const mids = kind.startsWith('profile') ? profileIds(mods) : ids(mods);
    if (kind === 'groupAdd' || kind === 'groupMove') {
      const held = groupsHolding(p.meta.groups, mids).map((h) => h.name);
      const options = (kind === 'groupAdd' ? groupsToJoin(p.meta.groups, mids) : groupsToMoveTo(p.meta.groups, mids)).map((g) => ({ id: g.name, label: g.name, hint: `${g.mods.length}` }));
      return (
        <ChooseDialog
          title={t(kind === 'groupAdd' ? 'modList.rowMenu.groupAddTitle' : 'modList.rowMenu.groupMoveTitle', { name })}
          blurb={t(kind === 'groupAdd' ? 'modList.rowMenu.groupAddBlurb' : 'modList.rowMenu.groupMoveBlurb')}
          options={options}
          onPick={pick((m, g) => joinGroup(m, g, kind === 'groupMove' ? held.filter((h) => h !== g) : []))}
          onClose={close}
        />
      );
    }
    if (kind === 'list') {
      const keys = keysOf(mods);
      return (
        <ChooseDialog
          title={t('dialogs.keep.listDialogTitle', { name })}
          blurb={t('dialogs.keep.listDialogBlurb')}
          options={lists.lists.map((l) => {
            const have = new Set(l.items.map(itemKey));
            return { id: l.id, label: l.name, hint: `${l.items.length}`, disabledReason: keys.every((k) => have.has(k)) ? t('dialogs.keep.alreadyIn') : undefined };
          })}
          onPick={pick(addToList)}
          onClose={close}
          allowNew={{
            placeholder: t('dialogs.keep.newListPlaceholder'),
            onCreate: async (listName) => {
              const list = await lists.create(listName);
              close();
              await addToList(mods, list.id);
            },
          }}
        />
      );
    }
    const join = kind === 'profileAdd';
    const options = join
      ? profilesToJoin(profileLikes, mids, p.activeProfileId).map((x) => ({ id: x.id, label: x.name, hint: t('dialogs.keep.profileHint', { count: x.members.length }) }))
      : profilesHolding(profileLikes, mids, p.activeProfileId).map((h) => ({ id: h.id, label: h.name, hint: mods.length > 1 ? `${h.count}/${mids.length}` : undefined }));
    return (
      <ChooseDialog
        title={t(join ? 'dialogs.keep.profileDialogTitle' : 'modList.rowMenu.profileRemoveTitle', { name })}
        blurb={t(join ? 'dialogs.keep.profileDialogBlurb' : 'modList.rowMenu.profileRemoveBlurb')}
        options={options}
        onPick={pick(join ? addToProfile : leaveProfile)}
        onClose={close}
      />
    );
  };

  return { groupItems, listItems, profileItems, node: dialog() };
}
