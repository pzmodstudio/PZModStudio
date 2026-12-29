import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LiveSnapshot } from '../types';
import { useMetricsVisible } from '../services/windows';
import { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService } from '../services/tauri';

const RUNNING_MS = 2000;
const CLOSED_MS = 6000;

interface GameLiveValue {
  snap: LiveSnapshot | null;
  /** Reads now (after something changed what the snapshot says). */
  refresh: () => void;
}

const GameLiveContext = createContext<GameLiveValue>({ snap: null, refresh: () => {} });

/**
 * The one reading of the running game for the whole window (game_live_cmd): the top strip and the
 * Monitor's Live panel share it. Paused while the window is hidden; off when nothing reads it.
 */
export const GameLiveProvider: React.FC<{ paths: StudioPathsUI; enabled: boolean; children: React.ReactNode }> = ({ paths, enabled, children }) => {
  const [snap, setSnap] = useState<LiveSnapshot | null>(null);
  const metricsVisible = useMetricsVisible();
  const active = enabled || metricsVisible;
  const readRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!active || !paths.is_valid) {
      setSnap(null);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    let seq = 0;
    const read = async () => {
      window.clearTimeout(timer);
      const mine = ++seq;
      const s = await TauriService.gameLive(paths);
      if (cancelled || mine !== seq) return;
      setSnap(s);
      if (!document.hidden) timer = window.setTimeout(read, s?.running ? RUNNING_MS : CLOSED_MS);
    };
    readRef.current = () => void read();
    const onVisible = () => {
      if (document.hidden) window.clearTimeout(timer);
      else void read();
    };
    document.addEventListener('visibilitychange', onVisible);
    void read();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      readRef.current = () => {};
    };
  }, [paths, active]);

  const refresh = useCallback(() => readRef.current(), []);
  const value = useMemo(() => ({ snap, refresh }), [snap, refresh]);
  return <GameLiveContext.Provider value={value}>{children}</GameLiveContext.Provider>;
};

export const useGameLive = () => useContext(GameLiveContext);
