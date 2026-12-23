import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Loader2 } from 'lucide-react';
import { PillExpansion, PillItem, elapsedText } from '../../utils/jobsPill';

export const PillBar: React.FC<{ progress: number | null }> = ({ progress }) => {
  const pct = progress != null ? Math.round(progress * 100) : null;
  return (
    <div className="pz-jp-track mt-1.5 h-1.5 rounded overflow-hidden">
      {pct != null ? <div className="pz-jp-fill h-full transition-[width] duration-500" style={{ width: `${pct}%` }} /> : <div className="pz-jp-sweepfill pz-jobs-pill-sweep h-full w-1/3" />}
    </div>
  );
};

const Row: React.FC<{ item: PillItem; now: number }> = ({ item, now }) => {
  const pct = item.progress != null ? Math.round(item.progress * 100) : null;
  const elapsed = elapsedText(item.started, now);
  return (
    <li className="px-3 py-2">
      <div className="flex items-center gap-2 min-w-0 text-[11px]">
        <Loader2 className="pz-jp-spinner w-3.5 h-3.5 shrink-0 pz-jobs-pill-spin" aria-hidden="true" />
        <span className="pz-jp-title flex-1 min-w-0 truncate font-semibold">{item.title}</span>
        {pct != null && <span className="pz-jp-pct pz-number font-mono shrink-0">{pct}%</span>}
      </div>
      <PillBar progress={item.progress} />
      <div className="pz-jp-step mt-1 flex items-center gap-2 text-[10px]">
        <span className="pz-quiet flex-1 min-w-0 truncate">{item.step}</span>
        {elapsed && <span className="pz-mono font-mono shrink-0">{elapsed}</span>}
      </div>
    </li>
  );
};

export const PillPanel: React.FC<{ view: PillExpansion; count: number; now: number; onCollapse: () => void; onSeeAll?: () => void }> = ({ view, count, now, onCollapse, onSeeAll }) => {
  const { t } = useTranslation();
  return (
    <div className="pz-menu pz-float pz-jobs-pill pz-jp-panel">
      <button type="button" onClick={onCollapse} aria-expanded="true" title={t('jobs.pill.collapse')} className="pz-jp-head">
        <span className="pz-count pz-jp-chip">{t('jobs.pill.active', { count })}</span>
        <span className="flex-1" />
        <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>
      <ul className="pz-jp-list">
        {view.rows.map((item) => (
          <Row key={item.id} item={item} now={now} />
        ))}
      </ul>
      {view.hidden > 0 && <div className="pz-jp-more pz-quiet px-3 py-1 text-[10px]">{t('jobs.pill.more', { count: view.hidden })}</div>}
      {onSeeAll && (
        <button type="button" onClick={onSeeAll} className="pz-jp-all">
          {t('jobs.pill.seeAll')}
        </button>
      )}
    </div>
  );
};
