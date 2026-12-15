import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { mediaSize } from '../../services/media';
import { MOVE_STEPS, StudioHomeMeasure, stepState } from '../../services/studioHome';
import { StudioJob, jobAmount, jobCurrent, jobProgress } from '../../utils/jobs';

export const MeasureLine: React.FC<{ measure: StudioHomeMeasure | null }> = ({ measure }) => {
  const { t } = useTranslation();
  return (
    <p role="status" className="flex items-center gap-2 font-semibold">
      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" aria-hidden="true" />
      {t('studioHome.measuring', { files: (measure?.files ?? 0).toLocaleString(), size: mediaSize(measure?.bytes ?? 0) || '0 KB' })}
    </p>
  );
};

export const MoveProgress: React.FC<{ job: StudioJob | null }> = ({ job }) => {
  const { t } = useTranslation();
  const current = job?.current || 'measuring';
  const p = job ? jobProgress(job) : null;
  const amount = !job ? '' : current === 'measuring' ? t('studioHome.measuring', { files: job.files_total.toLocaleString(), size: mediaSize(job.bytes_total) || '0 KB' }) : jobAmount(job, t);
  return (
    <section role="status" aria-live="polite" className="flex flex-col gap-2">
      <ol className="flex flex-wrap gap-x-3 gap-y-1">
        {MOVE_STEPS.map((step) => {
          const state = stepState(step, current);
          return (
            <li key={step} className={`flex items-center gap-1 ${state === 'now' ? 'font-semibold' : state === 'later' ? 'opacity-60' : ''}`}>
              {state === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
              ) : state === 'now' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" aria-hidden="true" />
              ) : (
                <Circle className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {t(`jobs.step.${step}`)}
            </li>
          );
        })}
      </ol>
      <div className="h-2 rounded bg-current/15 overflow-hidden">
        {p != null && current === 'copying' ? (
          <div className="h-full bg-sky-500 transition-[width] duration-500" style={{ width: `${Math.round(p * 100)}%` }} />
        ) : (
          <div className="h-full w-1/3 bg-sky-500/70 animate-pulse" />
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 font-mono">
        <span>{amount}</span>
        {job && <span>{jobCurrent(job, t)}</span>}
      </div>
      <p className="pz-quiet opacity-80">{t('studioHome.moving')}</p>
      <p className="pz-quiet opacity-80">{t('studioHome.closeHint')}</p>
    </section>
  );
};
