import React, { useEffect, useRef } from 'react';
import i18next from 'i18next';
import type { ActiveTab, AppProfile, ModInfo, TranslatedErrorCard } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService, reportBackendError, reportNotice } from '../services/tauri';
import { noteChange } from '../services/changes';
import { followErrorCards } from '../utils/errorCards';
import { keepListener } from '../utils/keepListener';
import { parseNoticePayload, splitNoticePlayer, type NoticeError } from '../utils/noticeCard';

interface BackendEventsInput {
  paths: StudioPathsUI;
  setErrorCards: React.Dispatch<React.SetStateAction<TranslatedErrorCard[]>>;
  loadErrorStats: () => Promise<void>;
  refreshActiveProfile: (customUserDir?: string) => Promise<AppProfile | null>;
  setMods: (mods: ModInfo[]) => void;
  setMonitorFocus: (focus: { error: NoticeError | null; token: number; player2?: boolean }) => void;
  show: (tab: ActiveTab) => void;
}

export const useBackendEvents = ({ paths, setErrorCards, loadErrorStats, refreshActiveProfile, setMods, setMonitorFocus, show }: BackendEventsInput) => {
  const loadErrorStatsRef = useRef(loadErrorStats);
  loadErrorStatsRef.current = loadErrorStats;
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    let sessionStarts = 0;

    const stopErrorCards = keepListener(followErrorCards(TauriService.listenSandboxErrorCards, TauriService.sandboxCardsSoFar, setErrorCards, () => sessionStarts));
    const stopSession = keepListener(
      TauriService.listenSandboxSessionStarted(() => {
        sessionStarts += 1;
        setErrorCards((prev) => prev.filter((c) => c.log));
        void loadErrorStatsRef.current();
      })
    );
    const stopOtherSession = keepListener(TauriService.listenLogSessionStarted((log) => {
      sessionStarts += 1;
      setErrorCards((prev) => prev.filter((c) => c.log !== log));
    }));

    return () => {
      stopErrorCards();
      stopSession();
      stopOtherSession();
    };
  }, [setErrorCards]);

  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  useEffect(() => {
    const stopPanic = keepListener(TauriService.listenStudioPanic((text) => reportBackendError('Studio background job', text)));
    const stopAgents = keepListener(
      TauriService.listenJavaAgentsSynced((changes) => {
        if (changes.removed.length === 0 && changes.restored.length === 0) return;
        reportNotice(i18next.t('notices.javaAgentsLater', {
          on: changes.restored.join(', ') || '-',
          off: changes.removed.join(', ') || '-',
        }));
      })
    );
    const stopNavigate = keepListener(
      TauriService.listenStudioNavigate((asked) => {
        const { player2, payload: screen } = splitNoticePlayer(asked);
        if (screen === 'monitor') {
          showRef.current('MONITOR');
          if (player2) setMonitorFocus({ error: null, token: Date.now(), player2 });
        }
        const noticed = parseNoticePayload(screen);
        if (noticed) {
          setMonitorFocus({ error: noticed, token: Date.now(), player2 });
          showRef.current('MONITOR');
        }
        if (screen === 'whats-new') showRef.current('WHATS_NEW');
      })
    );
    const stopProfile = keepListener(
      TauriService.listenProfileChangedInGame(async () => {
        const current = pathsRef.current;
        if (!current.is_valid) return;
        await refreshActiveProfile(current.user_zomboid_dir);
        const scanned = await TauriService.scanAllInstalledMods(current);
        if (scanned) setMods([...scanned]);
        noteChange('other');
      })
    );
    return () => {
      stopProfile();
      stopAgents();
      stopPanic();
      stopNavigate();
    };
  }, [refreshActiveProfile, setMods, setMonitorFocus]);
};
