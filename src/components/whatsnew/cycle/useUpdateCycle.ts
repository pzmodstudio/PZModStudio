import { useCallback, useEffect, useState } from 'react';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { CycleApi, CycleView } from './cycleApi';

/** The update cycle as the backend reads it; again every `every` ms and on `read()`. */
export function useUpdateCycle(paths: StudioPathsUI, want: boolean, every = 60000) {
  const [view, setView] = useState<CycleView | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useCallback(async () => {
    if (!paths.is_valid || !paths.user_zomboid_dir) return null;
    try {
      const v = await CycleApi.view(paths);
      setView(v);
      setFailed(false);
      return v;
    } catch {
      setFailed(true);
      return null;
    }
  }, [paths]);
  useEffect(() => {
    if (!want) return;
    void read();
    const timer = window.setInterval(() => void read(), every);
    return () => window.clearInterval(timer);
  }, [want, read, every]);
  return { view, failed, read };
}
