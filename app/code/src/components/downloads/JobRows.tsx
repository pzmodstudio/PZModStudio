import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Copy, EyeOff, FolderOpen, Loader2, X } from 'lucide-react';
import { JobsApi, reloadJobs, useJobs } from '../../services/jobs';
import { canOpenFolder, cancelView, jobAmount, jobCurrent, jobHeading, jobProgress, listedJobs } from '../../utils/jobs';

const btn = 'pz-btn pz-pill-s flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-50';
const tone: Record<string, string> = {
  running: 'border-sky-600/60 text-sky-200',
  done: 'border-emerald-600/60 text-emerald-300',
  failed: 'border-red-600/60 text-red-300',
  cancelled: 'border-slate-600/60 text-slate-300',
  interrupted: 'border-amber-600/60 text-amber-200',
};

/** The Studio's own copies beside Steam's downloads: what, from where to where, how far, stop when it can. */
export const JobRows: React.FC = () => {
  const { t } = useTranslation();
  const jobs = listedJobs(useJobs());
  const [error, setError] = useState<string | null>(null);
  if (jobs.length === 0) return null;
  const ended = jobs.filter((j) => j.state !== 'running');
  const call = (work: Promise<void>) =>
    work
      .then(() => setError(null))
      .catch((e) => setError(String(e).replace(/^[a-z_]+: /, '')))
      .finally(() => void reloadJobs());

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <Copy className="w-4 h-4 text-sky-300" aria-hidden="true" />
        <span className="text-xs font-semibold text-slate-200">{t('jobs.title')}</span>
        <span className="pz-quiet flex-1 text-[11px] text-slate-500">{t('jobs.blurb')}</span>
        {ended.length > 0 && (
          <button type="button" className={btn} onClick={() => void call(JobsApi.hide(null))}>
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> {t('downloads.clear')}
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-red-300">{error}</p>}
      <ul className="space-y-2">
        {jobs.map((j) => {
          const p = jobProgress(j);
          const stop = cancelView(j);
          const amount = jobAmount(j, t);
          return (
            <li key={j.id} className={`pz-list-row pz-card-flat pz-card-flat-s border border-slate-800 bg-slate-900/60 px-3 py-2 flex items-center gap-3 ${j.state === 'done' ? 'opacity-70' : ''}`}>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-sm text-slate-100 truncate">{jobHeading(j, t)}</span>
                  <span className="pz-quiet text-[10px] px-1.5 rounded border border-slate-700 text-slate-400 shrink-0">{t('jobs.kindLabel')}</span>
                </div>
                {(j.from || j.to) && <div className="pz-quiet text-[11px] text-slate-400 truncate" title={`${j.from}\n${j.to}`}>{t('jobs.fromTo', { from: j.from, to: j.to })}</div>}
                {j.state === 'running' && (
                  <div className="space-y-0.5">
                    <div className="h-1.5 rounded bg-slate-800 overflow-hidden">
                      {p != null ? <div className="h-full bg-sky-500 transition-[width] duration-500" style={{ width: `${Math.round(p * 100)}%` }} /> : <div className="h-full w-1/3 bg-sky-500/70 animate-pulse" />}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">{[amount, jobCurrent(j, t)].filter(Boolean).join(' · ')}</div>
                  </div>
                )}
                {j.state !== 'running' && amount && <div className="text-[10px] font-mono text-slate-500">{amount}</div>}
                {j.state === 'failed' && j.error && <div className="text-[11px] text-red-300">{j.error}</div>}
                {j.state === 'interrupted' && <div className="text-[11px] text-amber-200">{t('jobs.interrupted')}</div>}
                {stop === 'cannot' && j.no_cancel && <div className="pz-quiet text-[11px] text-slate-500">{t(`jobs.noCancelWhy.${j.no_cancel ?? 'half_copy'}`)}</div>}
                {stop === 'button' && j.cancel_note && <div className="pz-quiet text-[11px] text-slate-500">{t(`jobs.cancelNote.${j.cancel_note}`, { defaultValue: j.cancel_note })}</div>}
              </div>
              <span className={`pz-chip pz-stamp-s inline-flex items-center gap-1 px-2 py-0.5 border text-[10.5px] font-semibold shrink-0 ${tone[j.state] ?? tone.cancelled}`}>
                {j.state === 'running' ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : j.state === 'done' ? <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> : <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                {t(`jobs.state.${j.state}`)}
                {j.state === 'running' && p != null ? ` ${Math.round(p * 100)}%` : ''}
              </span>
              {stop === 'button' && (
                <button type="button" className={`${btn} hover:border-red-700/60`} onClick={() => void call(JobsApi.cancel(j.id))}>
                  <X className="w-3.5 h-3.5" aria-hidden="true" /> {t('taskbar.cancel')}
                </button>
              )}
              {canOpenFolder(j) && (
                <button type="button" className={btn} title={j.to} onClick={() => void JobsApi.open(j.id).then(() => setError(null), (e) => setError(String(e)))}>
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('jobs.openFolder')}
                </button>
              )}
              {stop === 'asked' && <span className="pz-quiet text-[11px] text-slate-400 shrink-0">{t('jobs.stopping')}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
