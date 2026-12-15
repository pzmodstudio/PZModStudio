import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Minus } from 'lucide-react';
import type { StepState } from './cycleApi';
import { stepLook } from './cycle';

const TONE: Record<string, string> = {
  ok: 'border-emerald-600/70 text-emerald-300',
  now: 'border-sky-500/80 text-sky-200',
  wait: 'border-amber-600/70 text-amber-300',
  warn: 'border-orange-600/70 text-orange-300',
  off: 'border-slate-700 text-slate-400',
  skip: 'border-slate-600 text-slate-500',
};

/** A cycle's steps in a row: number, name and a stamp (rubber stamp in Survival, plain in Classic). */
export const Stepper: React.FC<{ steps: { id: string; state: StepState; label: string; title?: string }[]; small?: boolean; onPick?: (id: string) => void; picked?: string | null }> = ({ steps, small, onPick, picked }) => {
  const { t } = useTranslation();
  return (
    <ol className={`flex flex-wrap items-stretch gap-1.5 ${small ? 'text-[10px]' : 'text-[11px]'}`}>
      {steps.map((s, i) => {
        const look = stepLook(s);
        const body = (
          <>
            <span className={`inline-flex items-center justify-center rounded-full border ${small ? 'w-4 h-4' : 'w-5 h-5'} ${TONE[look.tone]}`}>
              {s.state === 'done' ? <Check className="w-3 h-3" aria-hidden="true" /> : s.state === 'skipped' ? <Minus className="w-3 h-3" aria-hidden="true" /> : i + 1}
            </span>
            <span className={s.state === 'current' ? 'text-slate-100 font-semibold' : s.state === 'skipped' ? 'text-slate-500' : 'text-slate-300'}>{s.label}</span>
            <span className={`pz-stamp-s px-1 rounded border ${TONE[look.tone]} ${small ? 'text-[9px]' : 'text-[10px]'}`}>{t(`whatsNew.cycle.stamp.${look.stamp}`)}</span>
          </>
        );
        const cls = `flex items-center gap-1.5 rounded-md border px-2 py-1 ${picked === s.id ? 'border-sky-700/70 bg-sky-950/30' : 'border-slate-800 bg-slate-950/40'}`;
        return (
          <li key={s.id} title={s.title}>
            {onPick ? (
              <button type="button" onClick={() => onPick(s.id)} className={`${cls} cursor-pointer hover:border-slate-600`} aria-pressed={picked === s.id}>
                {body}
              </button>
            ) : (
              <span className={cls}>{body}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
};
