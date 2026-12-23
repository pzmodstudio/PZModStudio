import { useCallback, useEffect, useState } from 'react';
import type { BrainOverview, BrainPeriodReport, DedicatedServerStatus, DiskReport, PZServerConfig, SessionDiff } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { sharedBrainOverview } from '../../services/brainShared';
import { measuredFor, rememberMeasure } from '../../services/diskMeasure';

const WEEK = 7 * 86400;

/** A value read once and kept; null until it came (or when it could not be read). */
function useRead<T>(want: boolean, read: () => Promise<T>, deps: unknown[]): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!want) return;
    let alive = true;
    void read()
      .then((v) => alive && setValue(v))
      .catch(() => alive && setValue(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, ...deps]);
  return value;
}

/** The disk measurement the Disk tab shares; measured once per run unless asked again. */
export function useDisk(paths: StudioPathsUI, want: boolean) {
  const [disk, setDisk] = useState(() => measuredFor(paths));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const measure = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      setDisk(rememberMeasure(paths, await TauriService.diskReport(paths)));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [paths]);
  useEffect(() => {
    if (want && paths.is_valid && !measuredFor(paths)) void measure();
  }, [want, paths, measure]);
  return { report: disk?.report ?? (null as DiskReport | null), at: disk?.at ?? null, busy, failed, measure };
}

/** Whether Steam is running and signed in, asked again every 15 s, on focus, and on `check`. */
export function useSteamCheck(paths: StudioPathsUI, want: boolean) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!want) return;
    let alive = true;
    const ask = () => void TauriService.steamClientReady(paths).then((r) => alive && setReady(r));
    ask();
    window.addEventListener('focus', ask);
    const timer = window.setInterval(ask, 15000);
    return () => {
      alive = false;
      window.removeEventListener('focus', ask);
      window.clearInterval(timer);
    };
  }, [paths, want, asked]);
  const check = useCallback(() => {
    setReady(null);
    setAsked((n) => n + 1);
  }, []);
  return { ready, check };
}

export function useSteamRunning(paths: StudioPathsUI, want: boolean): boolean | null {
  return useSteamCheck(paths, want).ready;
}

export function useBrain(paths: StudioPathsUI, activeIds: string[], want: boolean) {
  const key = activeIds.join(',');
  const since = Math.floor(Date.now() / 1000 / 3600) * 3600 - WEEK;
  const overview = useRead<BrainOverview | null>(want, () => sharedBrainOverview(paths, activeIds), [paths, key]);
  const period = useRead<BrainPeriodReport | null>(want, () => TauriService.brainPeriod(paths, since), [paths, since]);
  return { overview, period, since };
}

export function useSessionDiffs(paths: StudioPathsUI, want: boolean) {
  return useRead<Record<string, SessionDiff>>(want, () => TauriService.saveSessionDiffs(paths), [paths]);
}

export function useServers(paths: StudioPathsUI, want: boolean) {
  const list = useRead<PZServerConfig[]>(want, () => TauriService.listServerConfigs(paths.user_zomboid_dir) as Promise<PZServerConfig[]>, [paths.user_zomboid_dir]);
  const status = useRead<DedicatedServerStatus>(want, () => TauriService.getDedicatedServerStatus(paths.user_zomboid_dir), [paths.user_zomboid_dir]);
  return { list, status };
}

export function useMcpPath(want: boolean) {
  return useRead<string>(want, () => TauriService.mcpServerPath(), []);
}

/** The last lines of console.txt, read again every few seconds while the card shows. */
export function useConsoleTail(paths: StudioPathsUI, want: boolean, lines = 8): string[] | null {
  const [tail, setTail] = useState<string[] | null>(null);
  useEffect(() => {
    if (!want || !paths.user_zomboid_dir) return;
    let alive = true;
    const file = `${paths.user_zomboid_dir.replace(/[\\/]+$/, '')}/console.txt`;
    const read = () =>
      void TauriService.readLogFile(file, lines)
        .then((l) => alive && setTail(l))
        .catch(() => alive && setTail(null));
    read();
    const timer = window.setInterval(read, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [paths.user_zomboid_dir, want, lines]);
  return tail;
}
