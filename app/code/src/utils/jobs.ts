import type { TrayJob } from './taskbar';
import { formatBytes } from './bytes';

type T = (key: string, options?: Record<string, unknown>) => string;

/** A long copy the app makes, as the job registry reports it (`studio-job`). */
export interface StudioJob {
  id: string;
  kind: string;
  title: string;
  from: string;
  to: string;
  bytes_done: number;
  bytes_total: number;
  files_done: number;
  files_total: number;
  steps_done: number;
  steps_total: number;
  state: 'running' | 'done' | 'failed' | 'cancelled' | 'interrupted';
  cancellable: boolean;
  cancel_note: string | null;
  no_cancel: string | null;
  cancel_asked: boolean;
  error: string | null;
  started: number;
  ended: number | null;
  current: string;
  quiet: boolean;
}

const DAY_S = 24 * 3600;
const QUIET_DONE_S = 60;

/** 0..1 when known: steps for a batch, else bytes, else files. */
export const jobProgress = (j: StudioJob): number | null => {
  if (j.state === 'done') return 1;
  if (j.state !== 'running') return null;
  if (j.steps_total > 1) return Math.min(1, j.steps_done / j.steps_total);
  if (j.bytes_total > 0) return Math.min(1, j.bytes_done / j.bytes_total);
  if (j.files_total > 0) return Math.min(1, j.files_done / j.files_total);
  return null;
};

/** The list with one job put in (new or newer), running first, newest first. */
export const mergeJob = (list: StudioJob[], job: StudioJob): StudioJob[] =>
  [job, ...list.filter((j) => j.id !== job.id)].sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running') || b.started - a.started);

/** Running ones, and those that ended in the last day. */
export const visibleJobs = (list: StudioJob[], nowS: number): StudioJob[] =>
  list.filter((j) => j.state === 'running' || nowS - (j.ended ?? j.started) < (j.quiet ? QUIET_DONE_S : DAY_S));

export const listedJobs = (list: StudioJob[]): StudioJob[] => list.filter((j) => !j.quiet || j.state === 'running');

/** The last folder of a path, for short lines. */
export const lastPart = (path: string): string => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path;

export const jobHeading = (j: StudioJob, t: T): string => t(`jobs.kind.${j.kind}`, { title: j.title });

export const STEP_KINDS = ['studio_home', 'studio_home_standard', 'doctor_update', 'security_scan', 'api_check', 'map_images', 'merger_package', 'bisect_start', 'performance_measure', 'workshop_upload'];

export const jobCurrent = (j: StudioJob, t: T): string => (STEP_KINDS.includes(j.kind) && j.current ? t(`jobs.step.${j.current}`, { defaultValue: j.current }) : j.current);

/** "1.2 GB / 4.0 GB · 3 of 5 mods", what is known only. */
export const jobAmount = (j: StudioJob, t: T): string => {
  const parts: string[] = [];
  if (j.bytes_total > 0) parts.push(`${formatBytes(j.bytes_done)} / ${formatBytes(j.bytes_total)}`);
  else if (j.bytes_done > 0) parts.push(formatBytes(j.bytes_done));
  if (j.kind === 'doctor_update') {
    parts.push(t('jobs.phases', { done: Math.min(j.steps_done + 1, j.steps_total), total: j.steps_total }));
    if (j.files_total > 0) parts.push(t('jobs.items', { done: j.files_done, total: j.files_total }));
  } else if (j.steps_total > 1) parts.push(t('jobs.steps', { done: j.steps_done, total: j.steps_total }));
  else if (j.files_total > 0) parts.push(t('jobs.files', { done: j.files_done, total: j.files_total }));
  return parts.join(' · ');
};

/** What the row offers about stopping: a button, "stopping...", or why there is none (only while it runs). */
export const cancelView = (j: StudioJob): 'button' | 'asked' | 'cannot' | null => {
  if (j.state !== 'running') return null;
  if (!j.cancellable) return 'cannot';
  return j.cancel_asked ? 'asked' : 'button';
};

/** The tray's items: running jobs only; click opens Downloads, right-click Cancel when it can stop. */
export const trayJobs = (list: StudioJob[], t: T, open?: () => void, cancel?: (id: string) => void): TrayJob[] =>
  list
    .filter((j) => j.state === 'running')
    .map((j) => ({
      id: j.id,
      title: jobHeading(j, t),
      progress: jobProgress(j),
      detail: [j.from || j.to ? t('jobs.fromTo', { from: lastPart(j.from), to: lastPart(j.to) }) : null, jobAmount(j, t), j.cancellable || j.quiet ? null : t('jobs.noCancel')].filter(Boolean).join('\n'),
      onOpen: open,
      onCancel: cancel && cancelView(j) === 'button' ? () => cancel(j.id) : undefined,
    }));

export const endNotice = (before: StudioJob | undefined, after: StudioJob): string | null =>
  before?.state === 'running' && after.state !== 'running' && !after.quiet ? `jobs.ended.${after.state === 'done' ? 'done' : after.state === 'failed' ? 'failed' : 'stopped'}` : null;

export const canOpenFolder = (j: StudioJob): boolean => j.state === 'done' && !!j.to.trim();
