import { useCallback, useEffect, useState } from 'react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi } from './buildsApi';
import type { GameBuildsView } from './gameBuilds';

/** The builds as the backend sees them: every `fast` ms while something moves (a copy, Steam
 * downloading), else every `slow` ms; `read()` looks again now. */
export function useGameBuilds(paths: StudioPathsUI | undefined, want: boolean, slow = 30000, fast = 2000) {
  const [view, setView] = useState<GameBuildsView | null>(null);
  const read = useCallback(async () => {
    if (!paths?.is_valid) return null;
    try {
      const v = await BuildsApi.view(paths);
      setView(v);
      return v;
    } catch {
      return null;
    }
  }, [paths]);
  const moving = !!view && (!!view.freeze?.running || !!view.steam?.updating || view.last_launch?.state === 'waiting');
  useEffect(() => {
    if (!want) return;
    void read();
    const timer = window.setInterval(() => void read(), moving ? fast : slow);
    return () => window.clearInterval(timer);
  }, [want, read, moving, slow, fast]);
  return { view, read };
}
