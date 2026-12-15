import type { AppProfile, ModInfo } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import type { StartReason } from '../utils/startScreen';
import { TauriService, explainError } from './tauri';

/** The mods on disk in a profile's order, its own on (the rest after them, off): what Activate shows in the Mod List. */
export const orderForProfile = (mods: ModInfo[], order: string[], activeIds: string[]): ModInfo[] => {
  const byId = new Map(mods.map((m) => [m.mod_id, m]));
  const on = new Set(activeIds);
  const out: ModInfo[] = [];
  for (const id of order) {
    const m = byId.get(id);
    if (m) {
      out.push({ ...m, enabled: on.has(id) });
      byId.delete(id);
    }
  }
  byId.forEach((m) => out.push({ ...m, enabled: on.has(m.mod_id) }));
  return out;
};

/**
 * Switches a profile on as the Profiles screen does (its saves, the game's list, then the load
 * order), but only when nothing needs the player's OK: a change to the game's launch file waits.
 * Returns the mods in its order, or why it did not switch.
 */
export const activateAtStart = async (
  paths: StudioPathsUI,
  inst: AppProfile,
  mods: ModInfo[],
): Promise<{ mods: ModInfo[] } | { reason: StartReason; error?: string }> => {
  const plan = await TauriService.javaAgentsPlan(paths, inst.active_mod_ids);
  if (plan?.gameRunning) return { reason: 'gameRunning' };
  if (plan && (plan.removed.length > 0 || plan.restored.length > 0)) return { reason: 'launchFile' };
  try {
    await TauriService.activateInstance(paths.user_zomboid_dir, inst.id);
    const ordered = orderForProfile(mods, inst.load_order, inst.active_mod_ids);
    await TauriService.saveMasterLoadOrder(paths.user_zomboid_dir, ordered.map((m) => m.mod_id), ordered.filter((m) => m.enabled).map((m) => m.mod_id), []);
    return { mods: ordered };
  } catch (err) {
    return { reason: 'failed', error: explainError(err) };
  }
};
