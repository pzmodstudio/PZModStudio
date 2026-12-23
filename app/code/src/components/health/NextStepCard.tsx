import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Footprints, Loader2 } from 'lucide-react';
import { TONE } from '../../theme/ui-browse';

export interface NextStepView {
  key: string;
  counter?: string;
  title: React.ReactNode;
  body?: React.ReactNode;
  effect?: string;
  live?: React.ReactNode;
  doLabel?: string;
  onDo?: () => void;
  why: React.ReactNode;
  tone: 'red' | 'amber';
}

export const NextStepCard: React.FC<{ step: NextStepView | null; result?: React.ReactNode; busy?: boolean; onNotNow: (key: string) => void }> = ({ step, result, busy = false, onNotNow }) => {
  const { t } = useTranslation();
  const [whyFor, setWhyFor] = useState<string | null>(null);
  if (!step && !result) return null;
  return (
    <section data-object="next-step" aria-label={t('diag.next.title')} className={`pz-card pz-card-s ${step ? TONE[step.tone] : TONE.green} flex flex-col gap-2 rounded-xl border border-sky-800/60 bg-slate-900/60 px-4 py-3`}>
      <div className="flex items-center gap-2">
        <Footprints className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
        <span className="pz-label text-[11px] font-bold uppercase tracking-wide text-sky-300">{t('diag.next.title')}</span>
        {step?.counter && <span className="pz-quiet text-[11px] text-slate-400">{step.counter}</span>}
      </div>
      {result && <div role="status" className="pz-body text-[12px] text-slate-200">{result}</div>}
      {step && (
        <>
          <div className="pz-body text-[13px] font-bold text-slate-100">{step.title}</div>
          {step.body && <div className="pz-body text-xs text-slate-300 leading-relaxed">{step.body}</div>}
          {step.effect && (
            <div className="pz-quiet flex items-start gap-1.5 text-[11px] text-slate-400">
              <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{step.effect}</span>
            </div>
          )}
          {step.live && <div key={step.key} data-object="next-step-live" className="rounded-md border border-line-soft bg-surface-deep/40 p-3">{step.live}</div>}
          {whyFor === step.key && <div className="pz-body rounded-md border border-slate-700 bg-slate-950/40 px-3 py-2 text-[11.5px] text-slate-300 leading-relaxed">{step.why}</div>}
          <div className="flex flex-wrap items-center gap-2">
            {step.doLabel && step.onDo && (
              <button type="button" data-tone="go" onClick={step.onDo} disabled={busy} className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer disabled:opacity-60">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                {step.doLabel}
              </button>
            )}
            <button type="button" data-tone="neutral" onClick={() => onNotNow(step.key)} className="pz-btn pz-pill-s px-3 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer">
              {t('diag.next.notNow')}
            </button>
            <button type="button" data-tone="neutral" aria-expanded={whyFor === step.key} onClick={() => setWhyFor(whyFor === step.key ? null : step.key)} className="pz-btn pz-btn-quiet px-2 py-1.5 text-xs text-sky-300 hover:text-sky-200 underline cursor-pointer">
              {t('diag.next.why')}
            </button>
          </div>
        </>
      )}
    </section>
  );
};
