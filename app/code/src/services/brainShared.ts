import type { BrainOverview, StudioPathsUI } from '../types';
import { cached, clearRemoteCache } from './cache';
import { onChange } from './changes';
import { TauriService } from './tauri';

export const BRAIN_TTL_MS = 5000;
const PREFIX = 'brain:';

onChange(() => clearRemoteCache(PREFIX));

export const keyOfBrain = (paths: StudioPathsUI, active?: string[]): string => `${PREFIX}${paths.user_zomboid_dir}|${active ? active.join(',') : '-'}`;

export const sharedBrainOverview = (paths: StudioPathsUI, active?: string[]): Promise<BrainOverview | null> =>
  cached(keyOfBrain(paths, active), () => TauriService.brainOverview(paths, active), BRAIN_TTL_MS);
