import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { TauriService } from './tauri';
import type { DownloadRow, DownloadsView, StudioPathsUI } from '../types';
import { isPending } from '../utils/downloads';

const ACTIVE_POLL_MS = 2000;
const IDLE_POLL_MS = 6000;

/** What the Workshop says of an item on the page: its name, size and picture. */
export type DownloadItemInfo = { title: string; size: number; preview: string | null };

interface DownloadsContextValue {
  view: DownloadsView | null;
  /** Each row's item, by Workshop id. */
  byId: Map<string, DownloadRow>;
  info: Map<string, DownloadItemInfo>;
  /** Reads the page again now (after an action). */
  refresh: () => void;
  /** Opens the Downloads page, when the app has one to open. */
  openPage?: () => void;
}

const DownloadsContext = createContext<DownloadsContextValue>({ view: null, byId: new Map(), info: new Map(), refresh: () => undefined });

/**
 * One reading of Steam's downloads for the whole window: the bar, the Downloads page and every
 * mod card that shows its own download read the same rows. Every 2 s while something is on its
 * way, every 6 s otherwise.
 */
export const DownloadsProvider: React.FC<{ paths: StudioPathsUI; openPage?: () => void; children: React.ReactNode }> = ({ paths, openPage, children }) => {
  const [view, setView] = useState<DownloadsView | null>(null);
  const [info, setInfo] = useState<Map<string, DownloadItemInfo>>(new Map());
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!paths.is_valid) return;
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      const v = await TauriService.downloadsView(paths);
      if (cancelled) return;
      if (v) setView(v);
      const busy = !!v && (v.steam.phase !== 'idle' || v.rows.some(isPending));
      timer = window.setTimeout(poll, busy ? ACTIVE_POLL_MS : IDLE_POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [paths, tick]);

  // Steam gives ids; the Workshop gives their names and sizes (one request for all of them).
  const asked = useRef<Set<string>>(new Set());
  const ids = [...(view?.rows.map((r) => r.id) ?? []), ...(view?.steam.items ?? []), ...(view?.steam.finished?.items ?? [])];
  const missing = [...new Set(ids)].filter((id) => !asked.current.has(id));
  const missingKey = missing.join(',');
  useEffect(() => {
    if (!missingKey) return;
    const wanted = missingKey.split(',');
    wanted.forEach((id) => asked.current.add(id));
    TauriService.workshopDetails(wanted)
      .then((items) =>
        setInfo((prev) => new Map([...prev, ...items.map((i) => [i.workshop_id, { title: i.found ? i.title : i.workshop_id, size: i.file_size, preview: i.preview_url }] as [string, DownloadItemInfo])]))
      )
      .catch(() => wanted.forEach((id) => asked.current.delete(id)));
  }, [missingKey]);

  const byId = useMemo(() => new Map((view?.rows ?? []).map((r) => [r.id, r])), [view]);
  const value = useMemo(() => ({ view, byId, info, refresh, openPage }), [view, byId, info, refresh, openPage]);
  return <DownloadsContext.Provider value={value}>{children}</DownloadsContext.Provider>;
};

export const useDownloads = () => useContext(DownloadsContext);

/** The download of one Workshop item while Steam still has to do it, or it failed; else null. */
export const useItemDownload = (workshopId: string | null | undefined): DownloadRow | null => {
  const { byId } = useContext(DownloadsContext);
  if (!workshopId) return null;
  const row = byId.get(workshopId);
  return row && (isPending(row) || row.state === 'failed') ? row : null;
};
