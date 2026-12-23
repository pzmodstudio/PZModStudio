import i18next, { type TFunction } from 'i18next';
import type { HealthFix, HealthIssue, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { loadCommunityIndex } from '../../services/communityIndex';
import { applyFix, disableWithUsers, offerable } from '../../utils/healthFix';
import { HealthListTarget, fixActsOn } from '../../utils/healthList';
import { openRequiredItem } from '../../utils/workshopRequirement';
import { YOUR_CALL_CODES } from '../../utils/fixAll';
import { ask } from '../common/ask';

export const ACTION_FIXES = new Set<HealthFix['action']>([
  'subscribe_workshop', 'open_workshop_page', 'make_compatible_copy', 'keep_version', 'remove_compatible_copy', 'merge_files', 'open_in_merger',
  'enable_shim_patch', 'remove_from_package', 'dismiss_known_issue', 'adopt_workshop_copy', 'recopy_workshop', 'update_package',
]);

export const effectKey = (fix: HealthFix): string => `health.effect.${fix.action}`;

export const fixLabel = (fix: HealthFix): string => {
  const t = i18next.t;
  switch (fix.action) {
    case 'enable_mod':
      return t('health.fix.enable', { id: fix.mod_id });
    case 'disable_mod':
      return t('health.fix.disable', { id: fix.mod_id });
    case 'move_before':
      return t('health.fix.moveBefore', { id: fix.mod_id, before: fix.before });
    case 'remove_from_list':
      return t('health.fix.remove', { entry: fix.entry });
    case 'replace_in_list':
      return t('health.fix.replace', { id: fix.mod_id, entry: fix.entry });
    case 'subscribe_workshop':
      return t('health.fix.searchWorkshop', { hint: fix.hint });
    case 'open_workshop_page':
      return t('health.fix.openWorkshop');
    case 'make_compatible_copy':
      return t('health.fix.makeCopy');
    case 'keep_version':
      return t('health.fix.keepVersion');
    case 'remove_compatible_copy':
      return t('health.fix.removeCopy');
    case 'merge_files':
      return t('health.fix.mergeAuto');
    case 'open_in_merger':
      return t('health.fix.openMerger');
    case 'enable_shim_patch':
      return t('health.fix.shimOn', { name: fix.name });
    case 'remove_from_package':
      return t('health.fix.removeFromPackage');
    case 'dismiss_known_issue':
      return t('health.fix.dismissKnown');
    case 'adopt_workshop_copy':
      return t('health.fix.adoptCopy');
    case 'recopy_workshop':
      return t('health.fix.recopy');
    case 'update_package':
      return t('health.fix.updatePackage');
  }
};

export const issueKey = (i: HealthIssue) => `${i.code}|${i.mod_id ?? ''}|${i.message}`;

export const offeredFixes = (issue: HealthIssue, mods: ModInfo[], listTarget: HealthListTarget) => {
  const applicable = issue.fixes.filter((f) => offerable(f) && fixActsOn(f.action, listTarget) && (ACTION_FIXES.has(f.action) || applyFix(mods, f) !== null));
  const offWithUsers = issue.code === 'zb_excluded' && applicable.length > 1 && applicable.every((f) => f.action === 'disable_mod');
  const enableThenMove = applicable.length === 2 && applicable[0].action === 'enable_mod' && applicable[1].action === 'move_before';
  return { applicable, enableThenMove, fixes: enableThenMove || offWithUsers ? [applicable[0]] : applicable };
};

export const opensOnly = (fix: HealthFix): boolean =>
  fix.action === 'open_in_merger' || fix.action === 'open_workshop_page' || fix.action === 'subscribe_workshop' || fix.action === 'keep_version';

export interface FixContext {
  paths: StudioPathsUI;
  mods: ModInfo[];
  t: TFunction;
  run: (go: (started: () => void) => boolean | Promise<boolean>) => void;
  say: (what: string) => void;
  nameOf: (id: string) => string;
  onRecheck: () => void;
  onApplyModList: (mods: ModInfo[]) => void;
  onOpenMerger: (relativePath: string) => void;
  onUpdatePatch?: (packageFolderName: string) => Promise<string | false>;
  onOpenInBrowser?: (workshopId: string) => void;
  onSearchInBrowser?: (text: string) => void;
  mergeFiles: (relativePaths: string[]) => Promise<boolean>;
  makeCompatibleCopy: (modId: string, started?: () => void) => Promise<boolean>;
  removeCompatibleCopy: (folder: string, started?: () => void) => Promise<boolean>;
  removeFromPackage: (pkg: string, relativePath: string, started?: () => void) => Promise<boolean>;
  adoptCopies: (folders: string[]) => Promise<string[]>;
  recopyAll: (modIds: string[]) => Promise<string[]>;
}

export const dispatchFix = (fix: HealthFix, issue: HealthIssue | undefined, c: FixContext) => {
  const { paths, mods, t, run, say, nameOf, onRecheck } = c;
  if (fix.action === 'merge_files') {
    run((started) => {
      started();
      return c.mergeFiles(fix.relative_paths);
    });
    return;
  }
  if (fix.action === 'open_in_merger') {
    c.onOpenMerger(fix.relative_path);
    return;
  }
  if (fix.action === 'make_compatible_copy') {
    run((started) => c.makeCompatibleCopy(fix.mod_id, started));
    return;
  }
  if (fix.action === 'remove_compatible_copy') {
    run((started) => c.removeCompatibleCopy(fix.folder, started));
    return;
  }
  if (fix.action === 'remove_from_package') {
    run((started) => c.removeFromPackage(fix.package, fix.relative_path, started));
    return;
  }
  if (fix.action === 'adopt_workshop_copy') {
    run(async (started) => {
      started();
      return (await c.adoptCopies([fix.folder])).length > 0;
    });
    return;
  }
  if (fix.action === 'recopy_workshop') {
    run(async (started) => {
      started();
      return (await c.recopyAll([fix.mod_id])).length > 0;
    });
    return;
  }
  if (fix.action === 'update_package') {
    run(async (started) => {
      started();
      const folder = c.onUpdatePatch ? await c.onUpdatePatch(fix.package) : false;
      say(folder ? t('health.packageUpdated', { name: nameOf(folder) }) : t('health.packageUpdateFailed'));
      onRecheck();
      return !!folder;
    });
    return;
  }
  if (fix.action === 'dismiss_known_issue') {
    run(async (started) => {
      started();
      try {
        await TauriService.dismissIndexIssue(paths, fix.mod_id, fix.title);
        void loadCommunityIndex(paths, true);
        say(t('health.dismissedDone', { name: nameOf(fix.mod_id) }));
        onRecheck();
        return true;
      } catch {
        return false;
      }
    });
    return;
  }
  if (fix.action === 'enable_shim_patch') {
    run(async (started) => {
      started();
      try {
        const written = await TauriService.setShimPatch(paths.user_zomboid_dir, fix.name, true);
        say(t('health.shimOnDone', { name: fix.name, count: written }));
        onRecheck();
        return true;
      } catch {
        return false;
      }
    });
    return;
  }
  if (fix.action === 'keep_version') {
    void (async () => {
      try {
        const kept = await TauriService.keepModVersion(paths, fix.mod_id);
        say(t('health.keptDone', { name: kept.mod_name, when: kept.kept_at }));
      } catch {
        return;
      }
    })();
    return;
  }
  if (fix.action === 'open_workshop_page') {
    if (c.onOpenInBrowser) c.onOpenInBrowser(fix.workshop_id);
    else TauriService.openExternalUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${fix.workshop_id}`);
    return;
  }
  if (fix.action === 'subscribe_workshop') {
    void openRequiredItem(
      issue?.mod_id,
      fix.hint,
      mods,
      (id) => (c.onOpenInBrowser ? c.onOpenInBrowser(id) : TauriService.openExternalUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`)),
      (text) => (c.onSearchInBrowser ? c.onSearchInBrowser(text) : TauriService.openExternalUrl(`https://steamcommunity.com/workshop/browse/?appid=108600&searchtext=${encodeURIComponent(text)}`))
    );
    return;
  }
  run(async (started) => {
    const off = fix.action === 'disable_mod' ? disableWithUsers(mods, fix.mod_id) : null;
    if (fix.action === 'disable_mod') {
      if (!off) return false;
      const name = nameOf(fix.mod_id);
      const users = off.users.join(', ');
      if (!(await ask(off.users.length ? t('health.confirmDisableWithUsers', { name, users }) : t('health.confirmDisable', { name })))) return false;
    }
    const next = off ? off.next : applyFix(mods, fix);
    if (!next) return false;
    started();
    c.onApplyModList(next);
    if (fix.action === 'move_before') {
      const moved = nameOf(fix.mod_id);
      const anchor = nameOf(fix.before);
      say(issue && YOUR_CALL_CODES.has(issue.code) ? t('health.nowUsesVersion', { anchor, moved }) : t('health.nowLoadsBefore', { moved, anchor }));
    } else if (fix.action === 'enable_mod') {
      say(t('health.switchedOn', { name: nameOf(fix.mod_id) }));
    } else if (fix.action === 'disable_mod') {
      say(off?.users.length ? t('health.switchedOffWithUsers', { name: nameOf(fix.mod_id), users: off.users.join(', ') }) : t('health.switchedOff', { name: nameOf(fix.mod_id) }));
    } else if (fix.action === 'remove_from_list') {
      say(t('health.outOfList', { entry: fix.entry }));
    } else if (fix.action === 'replace_in_list') {
      say(t('health.replaced', { name: nameOf(fix.mod_id), entry: fix.entry }));
    }
    return true;
  });
};
