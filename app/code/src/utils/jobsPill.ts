import type { SteamDownloads } from '../types';
import type { StudioJob } from './jobs';

export const FLASH_S = 5;

export type PillTone = 'running' | 'done' | 'failed';

export interface PillItem {
  id: string;
  title: string;
  step: string;
  progress: number | null;
  tone: PillTone;
  started: number | null;
}

export interface PillView {
  count: number;
  main: PillItem;
}

export const jobTone = (state: StudioJob['state']): PillTone => (state === 'running' ? 'running' : state === 'done' ? 'done' : 'failed');

export const recentEnded = (jobs: StudioJob[], nowS: number, flashS = FLASH_S): StudioJob | null =>
  jobs
    .filter((j) => j.state !== 'running' && j.ended != null && nowS - j.ended >= -2 && nowS - j.ended < flashS)
    .sort((a, b) => (b.ended ?? 0) - (a.ended ?? 0))[0] ?? null;

export const flashLeftMs = (job: StudioJob | null, nowS: number, flashS = FLASH_S): number | null =>
  job?.ended != null ? Math.max(0, Math.round((job.ended + flashS - nowS) * 1000)) : null;

export const steamProgress = (s: SteamDownloads): number | null => {
  if (s.phase === 'installing') return 1;
  if (!s.total_bytes || s.done_bytes == null) return null;
  return Math.min(1, Math.max(0, s.done_bytes / s.total_bytes));
};

export const pillView = (running: PillItem[], ended: PillItem[]): PillView | null => {
  if (running.length > 0) return { count: running.length, main: running[0] };
  if (ended.length > 0) return { count: 0, main: ended[0] };
  return null;
};

export const elapsedText = (startedS: number | null, nowS: number): string => {
  if (startedS == null || nowS < startedS) return '';
  const total = Math.floor(nowS - startedS);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

export const logSeconds = (at: string | null): number | null => {
  if (!at) return null;
  const ms = Date.parse(at.trim().replace(' ', 'T'));
  return Number.isNaN(ms) ? null : ms / 1000;
};
