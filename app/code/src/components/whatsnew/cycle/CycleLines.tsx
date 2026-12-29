import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers } from 'lucide-react';
import { Button } from '../../../theme/ui';
import type { CycleView } from './cycleApi';
import { cycleLine } from './cycle';
import { cycleTitle } from './GameCycles';
import { openCycle } from './cycleFocus';

const TONE = { todo: 'text-amber-300', ready: 'text-emerald-300', done: 'text-emerald-300' } as const;

export const CycleLines: React.FC<{ view: CycleView | null }> = ({ view }) => {
  const { t } = useTranslation();
  if (!view || view.cycles.length === 0) return null;
  return (
    <div className="pz-card pz-card-s border border-slate-700/80 bg-slate-900/70 px-4 py-2.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] gap-3">
      {view.cycles.map((c) => {
        const line = cycleLine(c);
        return (
          <div key={c.key} className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <p className={`flex-[1_1_12rem] min-w-0 text-xs ${TONE[line.state]}`}>{t(`whatsNew.cycle.line.${line.state}`, { title: cycleTitle(c, t), done: line.done, total: line.total })}</p>
            {line.state === 'todo' && <Button size="sm" kind="primary" className="ml-auto" onClick={() => openCycle(c.key)}>{t('whatsNew.cycle.hub.open')}</Button>}
          </div>
        );
      })}
    </div>
  );
};
