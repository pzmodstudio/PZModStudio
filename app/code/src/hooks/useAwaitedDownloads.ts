import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppProfile, ModInfo, profileMembers } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService } from '../services/tauri';
import { chainedPoll } from '../services/pollChain';
import { pickCollectionMods } from '../utils/collectionPick';
import { scanDownloads } from '../components/health/GuardianScanStore';
import { enableWithRequirements } from '../utils/planner';

interface AwaitedDownloadsInput {
  paths: StudioPathsUI;
  profiles: AppProfile[];
  activeProfile: AppProfile | null;
  setMods: (mods: ModInfo[]) => void;
  refreshActiveProfile: () => Promise<AppProfile | null>;
  persist: (mods: ModInfo[]) => void;
}

export const useAwaitedDownloads = ({ paths, profiles, activeProfile, setMods, refreshActiveProfile, persist }: AwaitedDownloadsInput) => {
  const [awaitedItems, setAwaitedItems] = useState<Map<string, { profileId: string | null; since: number; enable?: boolean; patienceMs?: number }>>(() => {
    try {
      return new Map(JSON.parse(localStorage.getItem('pz_awaited_workshop_items') ?? '[]'));
    } catch {
      return new Map();
    }
  });
  useEffect(() => {
    if (awaitedItems.size === 0) localStorage.removeItem('pz_awaited_workshop_items');
    else localStorage.setItem('pz_awaited_workshop_items', JSON.stringify([...awaitedItems]));
  }, [awaitedItems]);
  const [batchTotals, setBatchTotals] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('pz_awaited_batches') ?? '{}');
    } catch {
      return {};
    }
  });
  useEffect(() => {
    const waiting = new Set([...awaitedItems.values()].map((w) => w.profileId));
    const kept = Object.fromEntries(Object.entries(batchTotals).filter(([pid]) => waiting.has(pid)));
    if (Object.keys(kept).length !== Object.keys(batchTotals).length) setBatchTotals(kept);
    localStorage.setItem('pz_awaited_batches', JSON.stringify(kept));
  }, [awaitedItems, batchTotals]);
  const downloadBatches = useMemo(
    () =>
      Object.entries(batchTotals).map(([pid, total]) => ({
        profileId: pid,
        name: profiles.find((p) => p.id === pid)?.name ?? pid,
        total,
        left: [...awaitedItems.values()].filter((w) => w.profileId === pid).length,
      })),
    [batchTotals, awaitedItems, profiles]
  );
  const stopWaitingFor = useCallback((workshopIds: string[]) => {
    setAwaitedItems((prev) => new Map([...prev].filter(([id]) => !workshopIds.includes(id))));
  }, []);
  const stopWaiting = useCallback((profileId: string) => {
    setAwaitedItems((prev) => new Map([...prev].filter(([, w]) => w.profileId !== profileId)));
  }, []);
  const checkedAwaited = useRef(false);
  useEffect(() => {
    if (checkedAwaited.current || awaitedItems.size === 0) return;
    checkedAwaited.current = true;
    TauriService.workshopDetails([...awaitedItems.keys()])
      .then((details) => {
        const never = new Set(details.filter((d) => d.is_collection || !d.found || d.banned).map((d) => d.workshop_id));
        if (never.size > 0) setAwaitedItems((prev) => new Map([...prev].filter(([id]) => !never.has(id))));
      })
      .catch(() => undefined);
  }, [awaitedItems]);
  const handleSubscribed = useCallback(
    (workshopIds: string[], target?: { profileId: string; enable: boolean }) => {
      if (target) setBatchTotals((prev) => ({ ...prev, [target.profileId]: (prev[target.profileId] ?? 0) + workshopIds.length }));
      setAwaitedItems((prev) => {
        const next = new Map(prev);
        for (const id of workshopIds)
          next.set(id, target
            ? { profileId: target.profileId, since: Date.now(), enable: target.enable, patienceMs: 6 * 60 * 60 * 1000 }
            : { profileId: activeProfile?.id ?? null, since: Date.now() });
        return next;
      });
    },
    [activeProfile]
  );
  useEffect(() => {
    if (awaitedItems.size === 0 || !paths.is_valid) return;
    let cancelled = false;
    const check = async () => {
      const scanned = await TauriService.scanAllInstalledMods(paths);
      if (cancelled || !scanned) return;
      const landed = new Map<string, string[]>();
      const switchOn = new Set<string>();
      const leftOff = new Set<string>();
      const done: string[] = [];
      const installed: string[] = [];
      for (const [itemId, wait] of awaitedItems) {
        const arrived = scanned.filter((m) => m.workshop_id === itemId).map((m) => m.mod_id);
        if (arrived.length > 0) {
          installed.push(itemId);
          done.push(itemId);
          if (wait.profileId) landed.set(wait.profileId, [...(landed.get(wait.profileId) ?? []), ...arrived]);
          if (wait.profileId && wait.enable) {
            switchOn.add(wait.profileId);
            pickCollectionMods([itemId], scanned).off.forEach((id) => leftOff.add(id));
          }
        } else if (Date.now() - wait.since > (wait.patienceMs ?? 20 * 60 * 1000)) {
          done.push(itemId);
        }
      }
      if (done.length === 0) return;
      scanDownloads(paths.user_zomboid_dir, installed);
      setMods([...scanned]);
      const fresh: AppProfile[] = await TauriService.listInstances(paths.user_zomboid_dir).catch(() => []);
      for (const [profileId, modIds] of landed) {
        const profile = fresh.find((p) => p.id === profileId);
        if (!profile) continue;
        const members = profileMembers(profile);
        const added = modIds.filter((id) => !members.includes(id));
        if (switchOn.has(profileId) && !profile.is_active) {
          const on = modIds.filter((id) => !profile.active_mod_ids.includes(id) && !leftOff.has(id));
          if (on.length > 0 || added.length > 0) {
            await TauriService.updateInstance(paths.user_zomboid_dir, {
              ...profile,
              members: [...members, ...added],
              active_mod_ids: [...profile.active_mod_ids, ...on],
              load_order: [...profile.load_order, ...modIds.filter((id) => !profile.load_order.includes(id))],
            }).catch(() => null);
          }
          continue;
        }
        if (added.length > 0) {
          await TauriService.setProfileMembers(paths.user_zomboid_dir, profileId, [...members, ...added]).catch(() => null);
        }
        if (profile.is_active) {
          const updated = enableWithRequirements(scanned, modIds.filter((id) => !leftOff.has(id)));
          if (updated.some((m, i) => m.enabled !== scanned[i]?.enabled || m.mod_id !== scanned[i]?.mod_id)) {
            setMods(updated);
            persist(updated);
          }
        }
      }
      void refreshActiveProfile();
      setAwaitedItems((prev) => {
        const next = new Map(prev);
        for (const id of done) next.delete(id);
        return next;
      });
    };
    const stop = chainedPoll(check, awaitedItems.size > 50 ? 15000 : 6000);
    return () => {
      cancelled = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitedItems, paths, refreshActiveProfile]);
  return { downloadBatches, stopWaitingFor, stopWaiting, handleSubscribed };
};
