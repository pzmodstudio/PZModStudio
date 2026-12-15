import { useEffect, useState } from 'react';
import { TauriService } from '../services/tauri';
import type { ModuleLook } from '../utils/sidebarModules';

const cache = new Map<string, string | null>();
const keyOf = (id: string, look: ModuleLook) => `${id}|${look.image}|${look.imageAt ?? 0}`;

/** The modules' own pictures as data URLs, read once per picture. */
export function useTileImages(looks: Record<string, ModuleLook>): Record<string, string> {
  const wanted = Object.entries(looks).filter(([, l]) => l.image);
  const sig = wanted.map(([id, l]) => keyOf(id, l)).join(',');
  const [, bump] = useState(0);
  useEffect(() => {
    let live = true;
    const missing = wanted.filter(([id, l]) => !cache.has(keyOf(id, l)));
    if (missing.length === 0) return;
    void Promise.all(missing.map(async ([id, l]) => cache.set(keyOf(id, l), await TauriService.moduleTileGet(id)))).then(() => live && bump((n) => n + 1));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const out: Record<string, string> = {};
  for (const [id, l] of wanted) {
    const url = cache.get(keyOf(id, l));
    if (url) out[id] = url;
  }
  return out;
}
