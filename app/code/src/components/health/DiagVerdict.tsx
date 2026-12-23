import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, HelpCircle, Layers, Loader2 } from 'lucide-react';
import type { TopVerdict } from '../../utils/diagNext';

const LOOK: Record<TopVerdict['kind'], { icon: React.ElementType; color: string }> = {
  clear: { icon: CheckCircle2, color: 'text-emerald-400' },
  stops: { icon: AlertCircle, color: 'text-red-400' },
  cycle: { icon: Layers, color: 'text-amber-300' },
  checking: { icon: Loader2, color: 'text-sky-300 animate-spin' },
  unknown: { icon: HelpCircle, color: 'text-slate-400' },
};

export const verdictText = (v: TopVerdict, t: (k: string, o?: Record<string, unknown>) => string): string =>
  v.kind === 'stops' ? t('diag.verdict.modsStop', { count: v.count })
    : v.kind === 'clear' ? (v.todo > 0 ? t('diag.verdict.modsClearTodo', { count: v.todo }) : t('diag.verdict.modsClear'))
    : v.kind === 'cycle' ? t('diag.verdict.cycle.update', { count: v.left })
    : t(`diag.verdict.${v.kind}`);

export const DiagVerdict: React.FC<{ verdict: TopVerdict; sub?: React.ReactNode }> = ({ verdict, sub }) => {
  const { t } = useTranslation();
  const { icon: Icon, color } = LOOK[verdict.kind];
  return (
    <div data-object="diag-verdict" data-verdict={verdict.kind} className="flex items-start gap-2.5 min-w-0">
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
      <div className="flex flex-col min-w-0">
        <h1 className="pz-page-title text-base font-bold text-slate-100" title={t('health.blurb')}>{verdictText(verdict, t)}</h1>
        {sub && <div className="pz-quiet flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">{sub}</div>}
      </div>
    </div>
  );
};
