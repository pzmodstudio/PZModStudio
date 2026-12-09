import { useEffect, useState } from 'react';
import type { GameResources, StudioPathsUI } from '../../../types';
import { TauriService } from '../../../services/tauri';

export interface TrayRunning {
  res: GameResources | null;
  serverName: string | null;
}

/** Whether the game and the Studio's server run (and what they take): a quick look while one runs, a slow one otherwise. */
export function useTrayStatus(paths: StudioPathsUI | undefined): TrayRunning {
  const [res, setRes] = useState<GameResources | null>(null);
  const [serverName, setServerName] = useState<string | null>(null);
  useEffect(() => {
    if (!paths?.is_valid) return;
    let off = false;
    let timer: number | undefined;
    let named = false;
    const tick = async () => {
      window.clearTimeout(timer);
      const r = await TauriService.gameResources(paths);
      if (off) return;
      setRes(r);
      const server = !!r?.processes.some((p) => p.kind === 'server');
      if (server && !named) {
        const st = await TauriService.getDedicatedServerStatus(paths.user_zomboid_dir).catch(() => null);
        if (off) return;
        named = !!st?.is_running;
        setServerName(st?.server_name ?? null);
      } else if (!server) named = false;
      if (!document.hidden) timer = window.setTimeout(tick, r?.processes.length ? 3000 : 8000);
    };
    const onVisible = () => (document.hidden ? window.clearTimeout(timer) : void tick());
    document.addEventListener('visibilitychange', onVisible);
    void tick();
    return () => {
      off = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [paths]);
  return { res, serverName };
}
