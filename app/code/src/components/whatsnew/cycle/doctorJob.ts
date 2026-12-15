import type { StudioJob } from '../../../utils/jobs';

export const DOCTOR_PHASES = ['keep', 'read_old', 'read_new', 'compare', 'mod_calls', 'rules'] as const;

export const doctorCount = (j: Pick<StudioJob, 'files_done' | 'files_total'>): { done: number; total: number; share: number } | null =>
  j.files_total > 0 ? { done: Math.min(j.files_done, j.files_total), total: j.files_total, share: Math.min(1, j.files_done / j.files_total) } : null;

export const elapsedText = (startedSecs: number, nowMs: number): string => {
  const s = Math.max(0, Math.floor(nowMs / 1000) - startedSecs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
