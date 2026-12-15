import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { reportNotice } from './tauri';
import { endNotice, jobHeading, mergeJob, trayJobs, visibleJobs, StudioJob } from '../utils/jobs';
import type { TrayJob } from '../utils/taskbar';

export const JobsApi = {
  list: () => invoke<StudioJob[]>('jobs_list_cmd'),
  cancel: (id: string) => invoke<void>('jobs_cancel_cmd', { id }),
  hide: (ids: string[] | null) => invoke<void>('jobs_hide_cmd', { ids }),
  open: (id: string) => invoke<void>('jobs_open_cmd', { id }),
};

/** One list for the whole window: read once, then each `studio-job` event updates it. */
let jobs: StudioJob[] = [];
const subs = new Set<() => void>();
let started = false;

const set = (next: StudioJob[]) => {
  jobs = visibleJobs(next, Date.now() / 1000);
  subs.forEach((f) => f());
};

export const reloadJobs = () =>
  JobsApi.list()
    .then(set)
    .catch(() => undefined);

const startListening = () => {
  if (started) return;
  started = true;
  void listen<StudioJob>('studio-job', (e) => {
    const key = endNotice(jobs.find((j) => j.id === e.payload.id), e.payload);
    if (key) reportNotice(i18next.t(key, { what: jobHeading(e.payload, i18next.t), error: e.payload.error ?? '' }));
    set(mergeJob(jobs, e.payload));
  }).catch(() => undefined);
  void reloadJobs();
};

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Every copy the app makes: running, and ended in the last day. */
export function useJobs(): StudioJob[] {
  useEffect(startListening, []);
  return useSyncExternalStore(subscribe, () => jobs);
}

/** The running copies as tray items: click opens Downloads, right-click stops one that can stop. */
export function useTrayJobs(openDownloads?: () => void): TrayJob[] {
  const { t } = useTranslation();
  const list = useJobs();
  return useMemo(() => trayJobs(list, t, openDownloads, (id) => void JobsApi.cancel(id).catch(() => undefined)), [list, t, openDownloads]);
}
