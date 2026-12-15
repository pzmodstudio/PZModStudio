import { useEffect, useMemo, useState } from 'react';
import { TauriService } from '../services/tauri';
import type { ModInfo, StudioPathsUI } from '../types';

/** What a picture is wanted for: a mod (its poster, else its Workshop preview) or a Workshop item. */
export interface PicWant {
  key: string;
  mod?: Pick<ModInfo, 'poster_url' | 'workshop_id'>;
  workshopId?: string | null;
}

const posters = new Map<string, string | null>();

/** key -> picture, read once per session: posters from disk, the rest from one Workshop lookup. */
export function usePinImages(paths: StudioPathsUI | undefined, wants: PicWant[]): Record<string, string> {
  const [pics, setPics] = useState<Record<string, string>>({});
  const sig = useMemo(() => wants.map((w) => `${w.key}|${w.mod?.poster_url ?? ''}|${w.mod?.workshop_id ?? w.workshopId ?? ''}`).join(';'), [wants]);
  useEffect(() => {
    if (!paths?.is_valid || wants.length === 0) return;
    let off = false;
    void (async () => {
      const out: Record<string, string> = {};
      const fromWorkshop: { key: string; id: string }[] = [];
      for (const w of wants) {
        const file = w.mod?.poster_url;
        if (file) {
          if (!posters.has(file)) posters.set(file, await TauriService.readModImage(paths, file).catch(() => null));
          const src = posters.get(file);
          if (src) {
            out[w.key] = src;
            continue;
          }
        }
        const id = w.mod?.workshop_id ?? w.workshopId;
        if (id) fromWorkshop.push({ key: w.key, id });
      }
      if (fromWorkshop.length > 0) {
        const items = await TauriService.workshopDetails([...new Set(fromWorkshop.map((f) => f.id))]).catch(() => []);
        const byId = new Map(items.filter((i) => i.preview_url).map((i) => [i.workshop_id, i.preview_url!]));
        for (const f of fromWorkshop) if (byId.has(f.id)) out[f.key] = byId.get(f.id)!;
      }
      if (!off) setPics(out);
    })();
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, paths?.is_valid]);
  return pics;
}
