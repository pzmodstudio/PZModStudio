import React, { useEffect } from 'react';
import { useDownloads } from '../../services/downloads';
import { useJobs } from '../../services/jobs';
import { isPending } from '../../utils/downloads';
import { appBusyAttrs, setAttrs } from '../../theme/stateAttrs';

/**
 * Puts on <html> what a kit may show of the app's own long work (theme/stateAttrs):
 * data-downloading while Steam fetches Workshop items, data-busy-task="<kind>" while a long task
 * runs (a copy the app makes: its job kind; else "check" while Diagnostics checks the list).
 * Read from what the window already follows; nothing is drawn.
 */
export const BusyAttrs: React.FC<{ checking: boolean }> = ({ checking }) => {
  const { view } = useDownloads();
  const jobs = useJobs();
  const downloading = !!view && (view.steam.phase !== 'idle' || view.rows.some(isPending));
  const job = jobs.find((j) => j.state === 'running');
  const task = job ? job.kind : checking ? 'check' : null;
  useEffect(() => {
    setAttrs(document.documentElement, appBusyAttrs({ downloading, task }));
  }, [downloading, task]);
  useEffect(() => () => setAttrs(document.documentElement, appBusyAttrs({ downloading: false, task: null })), []);
  return null;
};
