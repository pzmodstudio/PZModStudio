import { useEffect, useState } from 'react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { HealthReport, ModInfo } from '../../types';
import { TauriService } from '../../services/tauri';
import { GameBuildsView, SAVED_KEY, pickChoice } from '../builds/gameBuilds';
import { reportForPlay } from '../../utils/playGate';

export const usePlayReport = (paths: StudioPathsUI, mods: ModInfo[], profileReport: HealthReport | null, builds: GameBuildsView | null): HealthReport | null => {
  const [played, setPlayed] = useState<HealthReport | null>(profileReport);
  const active = mods.filter((m) => m.enabled).map((m) => m.mod_id);
  const activeKey = active.join('|');
  const build = pickChoice(builds, localStorage.getItem(SAVED_KEY));
  const buildKey = build ? `${build.key}@${build.version ?? ''}` : '';
  useEffect(() => {
    let live = true;
    void reportForPlay(build, profileReport, (v) => TauriService.getModHealth(paths, active, true, v).then((h) => h.report).catch(() => null)).then((r) => live && setPlayed(r));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, profileReport, activeKey, buildKey]);
  return played;
};
