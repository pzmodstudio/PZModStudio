import { useEffect, useState } from 'react';
import { TauriService } from '../services/tauri';

const cache = new Map<string, string | null>();

/** Keeps the picture read for `id`; the older stamps of the same window or screen go (up to 25 MB each). */
export const keepLookImage = (id: string, url: string | null) => {
  const same = `${id.split('|').slice(0, 2).join('|')}|`;
  for (const k of cache.keys()) if (k !== id && k.startsWith(same)) cache.delete(k);
  cache.set(id, url);
};

export const lookImageCached = (id: string) => cache.get(id);

/** A window's or a screen's own picture as a data URL, read once per file and stamp. */
export function useLookImage(place: 'windows' | 'screens', key: string | null, file: string | undefined, stamp: number | undefined): string | null {
  const id = key && file ? `${place}|${key}|${file}|${stamp ?? 0}` : null;
  const [, bump] = useState(0);
  useEffect(() => {
    if (!id || !key || cache.has(id)) return;
    let live = true;
    void TauriService.lookImageGet(place, key)
      .catch(() => null)
      .then((url) => {
        keepLookImage(id, url);
        if (live) bump((n) => n + 1);
      });
    return () => {
      live = false;
    };
  }, [id, key, place]);
  return id ? (cache.get(id) ?? null) : null;
}
