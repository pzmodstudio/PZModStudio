import { caseLabels } from './caseLabels';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronDown, ChevronRight, Wand2 } from 'lucide-react';
import type { HealthFix, HealthIssue, IssueState } from '../../types';
import type { Check } from '../../services/didItWork';
import { DiagGroup, DiagGroups, GROUP_ORDER, STATE_OF_GROUP, WaitCard, groupCount } from '../../utils/diagGroups';
import { STATE_STYLE } from '../../utils/issueState';
import { STATE_TONE, TONE } from '../../theme/ui-browse';
import { clock, fixUndo } from '../../utils/fixCheck';

export interface FixSafe {
  count: number;
  label: string;
  title: string;
  onClick: () => void;
}

const FixedRow: React.FC<{ check: Check; label: string; onUndo?: (fix: HealthFix) => void }> = ({ check, label, onUndo }) => {
  const { t } = useTranslation();
  const undo = fixUndo(check);
  return (
    <div data-object="fixed-row" data-state="fixed" className={`pz-card pz-card-s ${TONE.green} flex items-center gap-3 px-3 py-2 border ${STATE_STYLE.handled.card}`}>
      <CheckCircle2 className={`w-4 h-4 shrink-0 ${STATE_STYLE.handled.iconColor}`} aria-hidden="true" />
      <span className="pz-body flex-1 min-w-0 text-xs text-slate-200 truncate">{label}</span>
      <span className="pz-label shrink-0 text-[11px] font-bold text-emerald-300">{t('diag.check.fixed', { time: clock(check.checked_at) })}</span>
      {undo && onUndo && (
        <button type="button" data-tone="neutral" onClick={() => onUndo(undo)} className="pz-btn pz-pill-s shrink-0 px-2 py-0.5 rounded text-[11px] text-slate-200 border border-slate-700 hover:bg-slate-800 cursor-pointer">
          {t('diag.check.undo')}
        </button>
      )}
    </div>
  );
};

export const FindingGroups: React.FC<{
  scope: string;
  data: DiagGroups;
  only?: DiagGroup[];
  countRows: (issues: HealthIssue[]) => number;
  renderItems: (issues: HealthIssue[], state: IssueState, key: string) => React.ReactNode;
  renderWait?: (w: WaitCard) => React.ReactNode;
  calls?: React.ReactElement[];
  fixed?: Check[];
  fixedLabel?: (c: Check) => string;
  onUndo?: (fix: HealthFix) => void;
  fixSafe?: FixSafe | null;
  isFolded: (key: string, group: DiagGroup) => boolean;
  onToggle: (key: string, group: DiagGroup) => void;
}> = ({ scope, data, only, countRows, renderItems, renderWait, calls = [], fixed = [], fixedLabel, onUndo, fixSafe, isFolded, onToggle }) => {
  const { t, i18n } = useTranslation();
  return (
    <div data-object="finding-groups" className="flex flex-col gap-3">
      {(only ?? GROUP_ORDER).map((g) => {
        const state = STATE_OF_GROUP[g];
        const ghosts = g === 'handled' ? fixed : [];
        const extra = g === 'yourCall' ? calls : [];
        const [cardsLabel, casesLabel] = caseLabels(i18n.language);
        const cards = countRows(data.groups[g]) + ghosts.length + extra.length + (g === 'goodToKnow' ? data.waits.length : 0);
        const count = groupCount(data, g) + ghosts.length + extra.length;
        if (count === 0 && ghosts.length === 0) return null;
        const key = `${scope}:${state}`;
        const folded = isFolded(key, g);
        const style = STATE_STYLE[state];
        const StateIcon = style.icon;
        return (
          <section key={g} data-group={g} className="flex flex-col gap-2">
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                data-tone="neutral"
                onClick={() => onToggle(key, g)}
                aria-expanded={!folded}
                className={`pz-card-flat pz-card-flat-s ${STATE_TONE[state]} flex flex-1 items-start gap-2 text-left px-3 py-2 border cursor-pointer ${style.card} hover:brightness-125`}
              >
                {folded ? <ChevronRight className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" /> : <ChevronDown className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />}
                <StateIcon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
                <span className="flex flex-col min-w-0">
                  <span className={`pz-section-title text-[13px] font-bold ${style.label}`}>
                    {t(`health.state.${state}.title`)} <span className="text-xs font-normal">{cardsLabel} {cards} · {casesLabel} {count}</span>
                  </span>
                  <span className="pz-quiet text-[11px] text-slate-300">{t(`health.state.${state}.hint`)}</span>
                </span>
              </button>
              {g === 'doNow' && fixSafe && fixSafe.count > 0 && (
                <button type="button" data-tone="go" data-help="health.fixAll" onClick={fixSafe.onClick} title={fixSafe.title} className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0">
                  <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {fixSafe.label}
                </button>
              )}
            </div>
            {!folded && (
              <>
                {ghosts.map((c) => <FixedRow key={c.id} check={c} label={fixedLabel?.(c) ?? c.target.mod_id} onUndo={onUndo} />)}
                {extra}
                {g === 'goodToKnow' && renderWait && data.waits.map((w) => <React.Fragment key={w.modId}>{renderWait(w)}</React.Fragment>)}
                {data.groups[g].length > 0 && renderItems(data.groups[g], state, key)}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
};
