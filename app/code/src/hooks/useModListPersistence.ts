import { useState } from 'react';
import { AppProfile, ModInfo, STUDIO_LINK_MOD_ID } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService, reportBackendError } from '../services/tauri';
import { orderForProfile } from '../services/startProfile';
import { TogglePlan, applyPlan, planIsSimple, planToggle } from '../utils/planner';

interface ModListPersistenceInput {
  paths: StudioPathsUI;
  mods: ModInfo[];
  setMods: (mods: ModInfo[]) => void;
  activeProfile: AppProfile | null;
  handleRefreshMods: () => Promise<void>;
  refreshActiveProfile: () => Promise<AppProfile | null>;
}

export const useModListPersistence = ({ paths, mods, setMods, activeProfile, handleRefreshMods, refreshActiveProfile }: ModListPersistenceInput) => {
  const autoPersistProfileChanges = async (updatedMods: ModInfo[]) => {
    const userDir = paths.user_zomboid_dir || '';
    const activeModIds = updatedMods.filter((m) => m.enabled).map((m) => m.mod_id);
    const fullLoadOrder = updatedMods.map((m) => m.mod_id);
    const kept = new Set(fullLoadOrder);
    const forget = mods.filter((m) => m.not_installed && !kept.has(m.mod_id)).map((m) => m.mod_id);

    try {
      await TauriService.saveMasterLoadOrder(userDir, fullLoadOrder, activeModIds, forget);
    } catch (err) {
      reportBackendError('Saving the load order', err);
      void handleRefreshMods();
    }
  };

  const handleReorderMods = (newOrder: ModInfo[]) => {
    setMods([...newOrder]);
    autoPersistProfileChanges(newOrder);
  };

  const [pendingPlan, setPendingPlan] = useState<TogglePlan | null>(null);
  const applyTogglePlan = (plan: TogglePlan, withExtras: boolean) => {
    const updated = applyPlan(mods, plan, withExtras);
    setPendingPlan(null);
    setMods(updated);
    autoPersistProfileChanges(updated);
  };

  const handleUnsubscribed = (modIds: string[]) => {
    if (modIds.length === 0) return;
    const gone = new Set(modIds);
    const updated = mods.filter((m) => !gone.has(m.mod_id));
    if (updated.length === mods.length) return;
    setMods(updated);
    autoPersistProfileChanges(updated);
  };

  const handleToggleMod = (modId: string) => {
    const target = mods.find((m) => m.mod_id === modId);
    if (!target) return;
    if (modId === STUDIO_LINK_MOD_ID && activeProfile && target.enabled) return;

    if (!modId.startsWith('Z_PZModStudio_')) {
      const plan = planToggle(mods, modId);
      if (!plan) return;
      if (planIsSimple(plan)) applyTogglePlan(plan, true);
      else setPendingPlan(plan);
      return;
    }

    const isSyntheticFusionPackage =
      modId.startsWith('Z_PZModStudio_') &&
      !modId.includes('Carrier') &&
      modId !== 'Z_PZModStudio_Bridge';

    if (isSyntheticFusionPackage && target.is_packaged === false) {
      return;
    }

    {
      const willEnable = !target.enabled;

      const updated = mods.map((m) => {
        if (m.mod_id === modId) {
          return { ...m, enabled: willEnable };
        }
        if (
          willEnable &&
          isSyntheticFusionPackage &&
          m.mod_id.startsWith('Z_PZModStudio_') &&
          !m.mod_id.includes('Carrier') &&
          m.mod_id !== 'Z_PZModStudio_Bridge'
        ) {
          return { ...m, enabled: false };
        }
        return m;
      });

      setMods(updated);
      autoPersistProfileChanges(updated);
    }
  };

  const handleApplyPresetLoadOrder = (presetLoadOrder: string[], activeIds: string[]) => {
    const reordered = orderForProfile(mods, presetLoadOrder, activeIds);
    setMods(reordered);
    autoPersistProfileChanges(reordered);
    refreshActiveProfile();
  };

  return { autoPersistProfileChanges, handleReorderMods, pendingPlan, setPendingPlan, applyTogglePlan, handleUnsubscribed, handleToggleMod, handleApplyPresetLoadOrder };
};
