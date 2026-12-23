import { useState, type Dispatch, type SetStateAction } from 'react';
import i18next from 'i18next';
import type { ModInfo, VfsConflict } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService } from '../services/tauri';
import type { MasterPatchResultUI } from '../services/tauri';
import { inform } from '../components/common/ask';
import { publishPlan } from '../utils/publishPlan';
import type { useModHealth } from './useModHealth';

interface PatchActionsInput {
  paths: StudioPathsUI;
  conflicts: VfsConflict[];
  setConflicts: Dispatch<SetStateAction<VfsConflict[]>>;
  openedPackageFolder: string | null;
  setOpenedPackageFolder: Dispatch<SetStateAction<string | null>>;
  setMods: (mods: ModInfo[]) => void;
  health: Pick<ReturnType<typeof useModHealth>, 'report' | 'recheck'>;
  handleRefreshMods: () => Promise<void>;
}

export const usePatchActions = ({ paths, conflicts, setConflicts, openedPackageFolder, setOpenedPackageFolder, setMods, health, handleRefreshMods }: PatchActionsInput) => {
  const [autoMergeResultModal, setAutoMergeResultModal] = useState<{
    patch_mod_dir: string;
    total_conflicts: number;
    files_written: number;
    polyfill_shim_written: boolean;
  } | null>(null);

  const handleRescan = async (packageFolder?: string) => {
    if (paths.is_valid) {
      const scannedConflicts = await TauriService.scanConflicts(paths, packageFolder ?? openedPackageFolder);
      setConflicts(scannedConflicts);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      if (allSubscribedMods) setMods([...allSubscribedMods]);
    }
  };

  const handleLoadMockups = (mockups: VfsConflict[]) => {
    setConflicts(mockups);
  };

  const tellWaiting = (waiting: VfsConflict[]) => {
    if (waiting.length === 0) return;
    const names = waiting.slice(0, 12).map((c) => `• ${c.relative_path} (${c.competing_mods.map((m) => m.mod_name).join(' / ')})`).join('\n');
    void inform(i18next.t('merger.waiting', { count: waiting.length, list: names + (waiting.length > 12 ? '\n…' : '') }));
  };

  const followPublished = (asked: string | undefined, result: MasterPatchResultUI): string => {
    const folder = result.package_folder || asked || 'Z_PZModStudio_MergedPatch';
    if (result.instead_of) setOpenedPackageFolder((open) => (open === result.instead_of ? folder : open));
    return folder;
  };

  const handleUpdatePatch = async (packageFolderName: string): Promise<string | false> => {
    if (!paths.is_valid) return false;
    try {
      const fresh = await TauriService.scanConflicts(paths, packageFolderName);
      setConflicts(fresh);
      const stalePaths = new Set((health.report?.issues ?? []).filter((i) => i.code === 'file_conflict_stale').map((i) => i.params?.path ?? '').filter(Boolean));
      const plan = publishPlan(fresh, { stalePaths });
      const result = await TauriService.generateMasterPatch({
        workshop_dir: paths.workshop_dir,
        pz_install_dir: paths.pz_install_dir,
        user_zomboid_dir: paths.user_zomboid_dir,
        mod_list_ini_path: paths.mod_list_ini_path,
        merged_files: plan.ship,
        package_folder_name: packageFolderName,
      });
      if (!result.success) return false;
      const waitingIds = new Set(plan.waiting.map((c) => c.id));
      setConflicts(fresh.map((c) => (waitingIds.has(c.id) ? c : { ...c, status: 'RESOLVED' as const })));
      tellWaiting(plan.waiting);
      await handleRefreshMods();
      void health.recheck();
      return followPublished(packageFolderName, result);
    } catch {
      return false;
    }
  };

  const handleAutoMergeAll = async (packageFolderName?: string): Promise<string | false> => {
    if (!paths.is_valid) {
      void inform(i18next.t('app.pathsFirst'));
      return false;
    }

    try {

      const plan = publishPlan(conflicts);
      const mergedFiles = plan.ship;

      const result = await TauriService.generateMasterPatch({
        workshop_dir: paths.workshop_dir,
        pz_install_dir: paths.pz_install_dir,
        user_zomboid_dir: paths.user_zomboid_dir,
        mod_list_ini_path: paths.mod_list_ini_path,
        merged_files: mergedFiles,
        package_folder_name: packageFolderName || undefined,
      });
      if (!result.success) return false;
      tellWaiting(plan.waiting);

      setAutoMergeResultModal({
        patch_mod_dir: result.patch_mod_dir,
        total_conflicts: conflicts.length,
        files_written: result.files_written,
        polyfill_shim_written: result.polyfill_shim_written,
      });

      await handleRefreshMods();
      return followPublished(packageFolderName, result);
    } catch {
      return false;
    }
  };

  const handleOptimizeAndResolve = async (packageFolderName?: string): Promise<string | false> => {
    const totalCount = conflicts.length;

    if (paths.is_valid && paths.user_zomboid_dir) {
      const plan = publishPlan(conflicts);
      const mergedFilesPayload = plan.ship;


      let result;
      try {
        result = await TauriService.generateMasterPatch({
          workshop_dir: paths.workshop_dir,
          pz_install_dir: paths.pz_install_dir,
          user_zomboid_dir: paths.user_zomboid_dir,
          mod_list_ini_path: paths.mod_list_ini_path,
          merged_files: mergedFilesPayload,
          package_folder_name: packageFolderName,
        });
      } catch {
        return false;
      }
      if (!result.success) return false;

      const waitingIds = new Set(plan.waiting.map((c) => c.id));
      setConflicts((prev) => prev.map((c) => (waitingIds.has(c.id) ? c : { ...c, status: 'RESOLVED' as const })));
      tellWaiting(plan.waiting);

      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      if (allSubscribedMods) setMods([...allSubscribedMods]);

      setAutoMergeResultModal({
        patch_mod_dir: result.patch_mod_dir,
        total_conflicts: totalCount,
        files_written: result.files_written,
        polyfill_shim_written: result.polyfill_shim_written,
      });
      return followPublished(packageFolderName, result);
    }
    return false;
  };

  const handleResolveConflict = async (
    conflictId: string,
    resolvedCode: string,
    packageFolderName?: string,
    relativePath?: string
  ): Promise<boolean> => {
    const markResolved = () =>
      setConflicts((prev) =>
        prev.map((c) =>
          c.id === conflictId ? { ...c, merged_output: resolvedCode, status: 'RESOLVED' as const } : c
        )
      );

    const targetConflict = conflicts.find((c) => c.id === conflictId);
    const path = targetConflict?.relative_path ?? relativePath;
    if (path && paths.user_zomboid_dir) {
      const saved = await TauriService.saveDraftResolution(
        paths.user_zomboid_dir,
        packageFolderName || 'Z_PZModStudio_MergedPatch',
        path,
        resolvedCode,
        'RESOLVED'
      );
      if (!saved) return false;
      markResolved();
      if (!targetConflict) await handleRescan(packageFolderName);
      return true;
    }
    markResolved();
    return true;
  };

  return { autoMergeResultModal, setAutoMergeResultModal, handleRescan, handleLoadMockups, handleUpdatePatch, handleAutoMergeAll, handleOptimizeAndResolve, handleResolveConflict };
};
