import type { BrainOverview, BrainSessionBrief, StudioPathsUI } from '../types';
import type { GameRun } from '../utils/runState';
import { sessionWentBadly } from '../utils/brain';
import { TauriService } from './tauri';
import { playUi, uiSoundStore } from './uiSound';

const CHECK_AFTER_MS = 5000;
const RECENT_S = 300;

export const runSound = (prev: GameRun | null, next: GameRun): 'game-start' | 'game-closed' | null => {
  if (prev === null || prev === next) return null;
  if (prev === 'closed') return 'game-start';
  return next === 'closed' ? 'game-closed' : null;
};

export const lastGameOf = (o: BrainOverview | null): BrainSessionBrief | null =>
  o ? ([o.last_report?.brief, ...o.recent].find((s) => s && s.kind === 'client' && !s.live) ?? null) : null;

export const closedBadly = (s: BrainSessionBrief | null, closedAt: number): boolean =>
  !!s && Math.max(s.ended, s.started) >= closedAt - RECENT_S && sessionWentBadly(s);

export const onGameRun = (paths: StudioPathsUI, prev: GameRun | null, next: GameRun): void => {
  const kind = runSound(prev, next);
  if (kind !== 'game-closed') {
    if (kind) playUi(kind);
    return;
  }
  const s = uiSoundStore.get();
  if (!s.on || !s.crash) return playUi('game-closed');
  const closedAt = Date.now() / 1000;
  window.setTimeout(() => {
    void TauriService.brainOverview(paths).then((o) => playUi(closedBadly(lastGameOf(o), closedAt) ? 'game-crashed' : 'game-closed'));
  }, CHECK_AFTER_MS);
};
