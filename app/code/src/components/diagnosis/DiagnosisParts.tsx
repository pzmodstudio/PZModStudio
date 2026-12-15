import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import type { Certainty, Tone } from './modDiagnosis';
import { Fold } from '../common/Condensed';

export const TONE_ICON: Record<Tone, { icon: React.ElementType; color: string }> = {
  good: { icon: CheckCircle2, color: 'text-emerald-400' },
  warn: { icon: AlertTriangle, color: 'text-amber-400' },
  bad: { icon: AlertCircle, color: 'text-red-400' },
  info: { icon: Info, color: 'text-sky-400' },
};

/** A link to the full place; only drawn when there is somewhere to go. */
export interface GoTo {
  label: string;
  onGo: () => void;
}

/**
 * One part of a diagnosis: its title, one short headline (state and number), what must show
 * (`children`), the long part folded under "Details", and where the full story is.
 */
export const DiagSection: React.FC<{ title: string; goTo?: GoTo | null; headline?: React.ReactNode; details?: React.ReactNode; detailsOpen?: boolean; children?: React.ReactNode }> = ({ title, goTo, headline, details, detailsOpen, children }) => (
  <section className="flex flex-col gap-1.5 py-2.5 border-b border-slate-800/80 last:border-b-0">
    <div className="flex items-center gap-2">
      <h3 className="pz-label flex-1 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">{title}</h3>
      {goTo && (
        <button type="button" onClick={goTo.onGo} className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer">
          {goTo.label} <ArrowRight className="w-3 h-3" aria-hidden="true" />
        </button>
      )}
    </div>
    <div className="pz-body text-[11.5px] text-slate-300 leading-relaxed flex flex-col gap-1">
      {headline}
      {children}
      {details && (
        <Fold defaultOpen={detailsOpen} className="pl-5">
          {details}
        </Fold>
      )}
    </div>
  </section>
);

export const Line: React.FC<{ tone: Tone; children: React.ReactNode; certainty?: Certainty }> = ({ tone, children, certainty }) => {
  const { icon: Icon, color } = TONE_ICON[tone];
  return (
    <div className="flex items-start gap-1.5">
      <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
      <span className="flex-1 min-w-0">{children}</span>
      {certainty && <CertaintyChip certainty={certainty} />}
    </div>
  );
};

const CHIP: Record<Certainty, string> = {
  known: 'border-emerald-700/70 text-emerald-300',
  likely: 'border-amber-700/70 text-amber-300',
  unknown: 'border-slate-700 text-slate-400',
};

export const CertaintyChip: React.FC<{ certainty: Certainty }> = ({ certainty }) => {
  const { t } = useTranslation();
  return (
    <span className={`shrink-0 inline-flex items-center gap-0.5 px-1.5 rounded border text-[10px] font-mono ${CHIP[certainty]}`} title={t(`modDiagnosis.certaintyTitle.${certainty}`)}>
      {certainty === 'unknown' && <HelpCircle className="w-2.5 h-2.5" aria-hidden="true" />}
      {t(`modDiagnosis.certainty.${certainty}`)}
    </span>
  );
};
