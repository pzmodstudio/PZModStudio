import { useEffect, useState } from 'react';
import { TauriService } from './tauri';
import type { StudioPathsUI } from '../components/settings/SettingsModule';

/**
 * Small pictures for mod rows, read once per session. A poster on disk is read through the backend
 * and shrunk to a thumbnail (a 178-mod list would otherwise keep 178 full posters in memory); a
 * Workshop preview is asked for in batches (one request for every row that came into view in the
 * same moment, 100 ids at most, one batch after another: never many at once).
 */

const THUMB = 96;
const done = new Map<string, string | null>();
const waiting = new Map<string, Promise<string | null>>();
const listeners = new Map<string, Set<() => void>>();

const settle = (key: string, src: string | null) => {
  done.set(key, src);
  waiting.delete(key);
  listeners.get(key)?.forEach((l) => l());
};

/** Draws the picture at thumbnail size; the original when the browser cannot (no canvas in tests). */
const shrink = (src: string): Promise<string> =>
  new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') return resolve(src);
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, THUMB / Math.max(img.naturalWidth, img.naturalHeight, 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/webp', 0.82));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

/** Steam's image service sends a small copy when asked. */
export const smallWorkshopUrl = (url: string): string =>
  /steamuserimages|steamusercontent|cloudflare\.steamstatic/.test(url) && !url.includes('?') ? `${url}?imw=${THUMB}&imh=${THUMB}&ima=fit&impolicy=Letterbox` : url;

// Workshop previews: queued for a moment, then asked for together.
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let chain: Promise<void> = Promise.resolve();

const flush = () => {
  timer = null;
  const ids = [...queue];
  queue = new Set();
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    chain = chain.then(async () => {
      const items = await TauriService.workshopDetails(part).catch(() => []);
      const by = new Map(items.filter((x) => x.preview_url).map((x) => [x.workshop_id, x.preview_url!]));
      for (const id of part) settle(`w:${id}`, by.has(id) ? smallWorkshopUrl(by.get(id)!) : null);
    });
  }
};

const askWorkshop = (id: string) => {
  const key = `w:${id}`;
  if (done.has(key) || waiting.has(key)) return;
  waiting.set(key, new Promise(() => undefined));
  queue.add(id);
  if (!timer) timer = setTimeout(flush, 40);
};

const askPoster = (paths: StudioPathsUI, file: string) => {
  const key = `p:${file}`;
  if (done.has(key) || waiting.has(key)) return;
  waiting.set(
    key,
    TauriService.readModImage(paths, file)
      .then(shrink)
      .catch(() => null)
      .then((src) => {
        settle(key, src);
        return src;
      }),
  );
};

const read = (poster: string | null, workshopId: string | null, preview: string | null): string | null | undefined => {
  if (poster) {
    const p = done.get(`p:${poster}`);
    if (p) return p;
    if (p === undefined) return undefined;
  }
  if (preview) return preview;
  if (workshopId) return done.get(`w:${workshopId}`);
  return null;
};

/**
 * The row's picture: its poster, else its Workshop preview, else null (the row shows its kind's
 * icon). `enabled` false (a row not in view) asks for nothing.
 */
export function useModThumb(paths: StudioPathsUI | undefined, poster: string | null, workshopId: string | null, preview: string | null, enabled = true): string | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const keys: string[] = [];
    if (poster && paths?.is_valid) {
      keys.push(`p:${poster}`);
      askPoster(paths, poster);
    }
    if (workshopId && !preview) {
      keys.push(`w:${workshopId}`);
      // The Workshop picture only when there is no poster, or once it turns out there is none.
      if (!poster || done.get(`p:${poster}`) === null) askWorkshop(workshopId);
    }
    const on = () => {
      if (poster && done.get(`p:${poster}`) === null && workshopId && !preview) askWorkshop(workshopId);
      bump((n) => n + 1);
    };
    for (const k of keys) {
      if (!listeners.has(k)) listeners.set(k, new Set());
      listeners.get(k)!.add(on);
    }
    return () => {
      for (const k of keys) listeners.get(k)?.delete(on);
    };
  }, [paths, poster, workshopId, preview, enabled]);
  return read(poster, workshopId, preview) ?? null;
}
