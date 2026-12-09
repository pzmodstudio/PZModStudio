import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { GameNews } from './gameNews';

/** The game's news and builds as the Studio keeps them; read again every 10 minutes and on `refresh`. */
export function useGameNews(paths: StudioPathsUI, want: boolean) {
  const [data, setData] = useState<GameNews | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const read = useCallback(
    async (refresh: boolean) => {
      if (refresh) setBusy(true);
      try {
        setData(await invoke<GameNews>('game_news_cmd', { paths, refresh }));
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        if (refresh) setBusy(false);
      }
    },
    [paths],
  );
  useEffect(() => {
    if (!want || !paths.is_valid) return;
    void read(false);
    const timer = window.setInterval(() => void read(false), 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [want, paths, read]);
  return { data, busy, failed, refresh: () => void read(true) };
}
