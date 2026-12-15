import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { Button } from '../../../theme/ui';
import { JobsApi, useJobs } from '../../../services/jobs';
import { StudioJob } from '../../../utils/jobs';
import { DOCTOR_PHASES, doctorCount, elapsedText } from './doctorJob';

export const DoctorProgress: React.FC<{ job: StudioJob }> = ({ job }) => {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const at = DOCTOR_PHASES.indexOf(job.current as (typeof DOCTOR_PHASES)[number]);
  const count = doctorCount(job);
  return (
    <section role="status" aria-live="polite" className="pz-card flex flex-col gap-2 rounded-md border border-sky-800/60 bg-slate-950/50 p-3 text-[11px]">
      <div className="flex items-center gap-2 font-semibold text-sky-200">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
        </span>
        <span className="truncate">{t(`jobs.step.${job.current || 'keep'}`)}</span>
        <span className="pz-quiet ml-auto font-mono text-slate-400">{elapsedText(job.started, now)}</span>
      </div>
      <ol className="flex flex-wrap gap-x-3 gap-y-1 text-slate-400">
        {DOCTOR_PHASES.map((p, i) => (
          <li key={p} className={`flex items-center gap-1 ${i === at ? 'font-semibold text-slate-200' : i > at ? 'opacity-60' : ''}`}>
            {i < at ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" /> : i === at ? <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" aria-hidden="true" /> : <Circle className="w-3.5 h-3.5" aria-hidden="true" />}
            {t(`whatsNew.cycle.doctor.phase.${p}`)}
          </li>
        ))}
      </ol>
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden" aria-hidden="true">
        {count ? (
          <div className="h-full bg-sky-500 transition-[width] duration-300" style={{ width: `${Math.round(count.share * 100)}%` }} />
        ) : (
          <div className="h-full w-1/3 rounded-full bg-sky-400 animate-indeterminate" />
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 font-mono text-slate-300">
        <span>{t('jobs.phases', { done: Math.max(at, 0) + 1, total: DOCTOR_PHASES.length })}</span>
        {count && <span>{t(`whatsNew.cycle.doctor.count.${job.current === 'mod_calls' ? 'mods' : 'files'}`, { done: count.done.toLocaleString(), total: count.total.toLocaleString() })}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-slate-400">
        <span>{t('whatsNew.cycle.doctor.wait')}</span>
        {job.cancellable && !job.cancel_asked && <Button size="sm" kind="quiet" onClick={() => void JobsApi.cancel(job.id).catch(() => undefined)}>{t('whatsNew.cycle.doctor.stop')}</Button>}
        {job.cancel_asked && <span>{t('jobs.stopping')}</span>}
      </div>
    </section>
  );
};

export const useDoctorJob = (): StudioJob | null => useJobs().find((j) => j.kind === 'doctor_update' && j.state === 'running') ?? null;
