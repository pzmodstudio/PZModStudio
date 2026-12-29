import { useCallback, useEffect, useState } from 'react';
import i18next from 'i18next';
import type { ActiveTab, AppProfile, ModInfo, VfsConflict } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import type { StartNoteData } from '../components/hub/StartNote';
import { TauriService } from '../services/tauri';
import { startLiveConsole } from '../services/liveConsole';
import { activateAtStart } from '../services/startProfile';
import { advance, phaseProgress, rollNames, type InitPhase, type RolledName } from '../components/layout/splashProgress';
import { OLD_START_KEY, START_KEY, moduleKey, readStart, startStep } from '../utils/startScreen';
import { readUiMode } from '../utils/uiMode';
import { readDevChoice } from '../utils/devMode';

interface BootstrapInput {
  setPaths: (paths: StudioPathsUI) => void;
  refreshActiveProfile: (customUserDir?: string) => Promise<AppProfile | null>;
  setMods: (mods: ModInfo[]) => void;
  setConflicts: (conflicts: VfsConflict[]) => void;
  setStartNote: (note: StartNoteData | null) => void;
  show: (tab: ActiveTab) => void;
}

export const useBootstrap = ({ setPaths, refreshActiveProfile, setMods, setConflicts, setStartNote, show }: BootstrapInput) => {
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [initStatusMessage, setInitStatusMessage] = useState<string>(() => i18next.t('app.init.start'));
  const [initProgress, setInitProgress] = useState<number>(0);
  const [initNames, setInitNames] = useState<RolledName[]>([]);
  const showPhase = useCallback((phase: InitPhase, done?: number, total?: number) => {
    if (done === undefined) performance.mark?.(`studio:init:${phase}`);
    setInitProgress((p) => advance(p, phaseProgress(phase, done, total)));
  }, []);

  useEffect(() => {
    const initPaths = async () => {
      try {
        setInitStatusMessage(i18next.t('app.init.paths'));
        showPhase('paths');
        const savedProfile = await TauriService.loadSavedPathsProfile();
        setPaths(savedProfile);

        if (savedProfile.is_valid) {
          setInitStatusMessage(i18next.t('app.init.reading'));
          showPhase('profiles');
          const active = await refreshActiveProfile(savedProfile.user_zomboid_dir);

          setInitStatusMessage(i18next.t('app.init.looking'));
          showPhase('mods');
          let rolled = 0;
          const stopWatching = await TauriService.listenScanProgress((tick) => {
            showPhase('mods', tick.done, tick.total);
            if (tick.total > 0) setInitStatusMessage(i18next.t('app.init.counted', { done: Math.min(tick.done, tick.total), total: tick.total }));
            if (tick.names.length === 0) return;
            const first = rolled;
            rolled += tick.names.length;
            setInitNames((list) => rollNames(list, tick.names, first));
          }).catch(() => null);
          const allSubscribedMods = await TauriService.scanAllInstalledMods(savedProfile).finally(() => stopWatching?.());
          if (allSubscribedMods) {
            setMods([...allSubscribedMods]);
            setInitStatusMessage(i18next.t('app.init.loaded', { count: allSubscribedMods.length }));
          }
          setConflicts([]);
          showPhase('opening');

          const choice = readStart(localStorage.getItem(START_KEY), localStorage.getItem(OLD_START_KEY));
          const list = choice.kind === 'module' && choice.profile !== 'active' ? await TauriService.listInstances(savedProfile.user_zomboid_dir).catch(() => [] as AppProfile[]) : [];
          const named = list.find((p) => choice.kind === 'module' && p.id === choice.profile);
          const step = startStep(choice, {
            mode: readUiMode(),
            developer: readDevChoice(),
            activeId: active?.id ?? null,
            profileIds: list.map((p) => p.id),
            gameRunning: named && !named.is_active ? (await TauriService.gameStatus()) !== null : false,
          });
          const noteFor = (reason: StartNoteData['reason'], error?: string): StartNoteData | null =>
            choice.kind === 'module' ? { reason, module: moduleKey(choice.module), name: named?.name ?? choice.profileName, error } : null;
          if ('reason' in step) {
            setStartNote(noteFor(step.reason));
            show('HOME');
          } else if (step.activate && named) {
            setInitStatusMessage(i18next.t('settings.startAt.switching', { name: named.name }));
            const done = await activateAtStart(savedProfile, named, allSubscribedMods ?? []);
            if ('mods' in done) {
              setMods(done.mods);
              await refreshActiveProfile(savedProfile.user_zomboid_dir);
              show(step.tab);
            } else {
              setStartNote(noteFor(done.reason, done.error));
              show('HOME');
            }
          } else {
            show(step.tab);
          }
        } else {
          setInitStatusMessage(i18next.t('app.init.setup'));
          showPhase('opening');
        }

        setInitStatusMessage(i18next.t('app.init.done'));
        showPhase('ready');
        void TauriService.recordStartup().catch(() => undefined);
      } catch (e) {
        console.error('Initialization error:', e);
      } finally {
        setTimeout(() => {
          setIsInitializing(false);
        }, 150);
      }
    };
    initPaths();
    startLiveConsole();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { isInitializing, initStatusMessage, initProgress, initNames };
};
