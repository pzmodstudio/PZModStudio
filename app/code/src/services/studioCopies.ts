import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../types';
import type { CopyPlace } from '../utils/copies';
import { useJobs } from './jobs';

export const CopiesApi = {
  list: (paths: StudioPathsUI, kinds: string[] | null) => invoke<CopyPlace[]>('studio_copies_cmd', { paths, kinds }),
  remove: (paths: StudioPathsUI, key: string, to: 'recycle' | 'studio_bin') => invoke<CopyPlace>('studio_copies_remove_cmd', { paths, key, to }),
  putBack: (paths: StudioPathsUI, key: string) => invoke<void>('studio_copies_put_back_cmd', { paths, key }),
  open: (paths: StudioPathsUI, key: string) => invoke<void>('studio_copies_open_cmd', { paths, key }),
};

/** "The Studio's copies" (Diagnostics > Disk) opens from any screen. */
export const OPEN_COPIES_EVENT = 'pzms-open-copies';
export const openStudioCopies = () => window.dispatchEvent(new CustomEvent(OPEN_COPIES_EVENT));

/** The last full measurement, for the Hub's line (measuring walks folders: seconds). */
export let lastCopies: { places: CopyPlace[]; at: number } | null = null;

/** The places of these kinds (all when null), measured again when a copy ends. */
export function useCopyPlaces(paths: StudioPathsUI, kinds: string[] | null) {
  const [places, setPlaces] = useState<CopyPlace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = kinds ? kinds.join(',') : '';
  const ended = useJobs().filter((j) => j.state !== 'running').length;
  const load = useCallback(async () => {
    if (!paths.is_valid) return;
    setLoading(true);
    try {
      const list = await CopiesApi.list(paths, key ? key.split(',') : null);
      setPlaces(list);
      setError(null);
      if (!key) lastCopies = { places: list, at: Date.now() };
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [paths, key]);
  useEffect(() => {
    void load();
  }, [load, ended]);
  return { places, error, loading, reload: load };
}
