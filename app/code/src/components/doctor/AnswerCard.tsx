import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Lightbulb, Loader2, X } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoreDetails } from '../common/MoreDetails';
import { menuSubjectProps } from '../common/ContextMenu';
import { DoctorCard } from './doctorCard';
import { Button } from '../../theme/ui';

type Step = 'ask' | 'busy' | 'done' | 'no';

export const AnswerCard: React.FC<{ paths: StudioPathsUI; card: DoctorCard; onClose?: () => void; children?: React.ReactNode }> = ({ card, onClose, children }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<Record<number, { step: Step; result?: string }>>({});
  useEffect(() => {
    setOpen(false);
    setSteps({});
  }, [card]);
  const lines = card.lines ?? [];
  const many = lines.length > 2;
  const shown = !many || open;
  const set = (i: number, step: Step, result?: string) => setSteps((s) => ({ ...s, [i]: { step, result } }));

  const run = async (i: number) => {
    const a = card.actions![i];
    if (a.kind === 'nav') return void a.run();
    set(i, 'busy');
    try {
      const result = await a.run();
      if (result === null) return set(i, 'ask');
      set(i, 'done', result || t('doctorChat.done'));
    } catch (err) {
      set(i, 'ask', t('doctorChat.failed', { reason: String(err) }));
    }
  };

  return (
    <div
      data-part="answer"
      {...menuSubjectProps('line', card.text, () => [])}
      data-menu-text={[card.text, card.advice, ...lines].filter(Boolean).join('\n')}
      className="pz-card-flat border border-slate-800 bg-slate-950/60 px-3 py-2 text-[12px] leading-relaxed text-slate-200"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <div className="pz-body flex-1 whitespace-pre-wrap">{card.text}</div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('doctor.close')} className="pz-btn-icon text-slate-500 hover:text-slate-300 cursor-pointer">
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
      {card.advice && (
        <div className="pz-note mt-1.5 flex items-start gap-1.5 border border-amber-800/50 bg-amber-950/20 px-2 py-1 text-amber-100">
          <Lightbulb className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{card.advice}</span>
        </div>
      )}
      {many && (
        <button type="button" onClick={() => setOpen(!open)} className="pz-btn-quiet mt-1 flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer">
          {shown ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronRight className="w-3 h-3" aria-hidden="true" />}
          {shown ? t('doctorChat.hide') : t('doctorChat.details', { count: lines.length })}
        </button>
      )}
      {shown && lines.length > 0 && (
        <ul className="pz-quiet mt-1 space-y-1 list-disc pl-4 text-slate-300">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {card.actions && card.actions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {card.actions.map((a, i) => {
            const s = steps[i]?.step ?? 'ask';
            if (a.kind === 'nav') {
              return (
                <Button key={i} size="sm" tone="neutral" onClick={() => void run(i)}>
                  {a.label}
                </Button>
              );
            }
            if (s === 'busy') return <Loader2 key={i} className="w-3.5 h-3.5 animate-spin text-violet-300" aria-hidden="true" />;
            if (s !== 'ask') return <span key={i} className={`text-[11px] ${s === 'done' ? 'text-emerald-300' : 'text-slate-400'}`}>{a.label}: {steps[i]?.result}</span>;
            return (
              <span key={i} className="flex items-center gap-1">
                {steps[i]?.result && <span role="alert" className="text-warn-300">{steps[i].result}</span>}
                <Button kind="primary" size="sm" tone="go" onClick={() => void run(i)}>
                  {a.label}
                </Button>
                <Button kind="quiet" size="sm" tone="neutral" onClick={() => set(i, 'no', t('doctorChat.cancelled'))}>
                  {t('doctorChat.cancel')}
                </Button>
              </span>
            );
          })}
        </div>
      )}
      {card.source && <MoreDetails>{t('doctorChat.source', { source: card.source })}</MoreDetails>}
    </div>
  );
};
