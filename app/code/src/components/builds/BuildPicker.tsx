import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Layers } from 'lucide-react';
import { BuildChoice, GameBuildsView, branchKind, choiceLabel, isStable, openGameBuilds, problemText, selectorShown } from './gameBuilds';

/** The Play menu's "Game build" part: which build Play starts, each with the data folder it uses. */
export const BuildPicker: React.FC<{ view: GameBuildsView; chosen: BuildChoice | null; onPick: (key: string) => void; onClose: () => void }> = ({ view, chosen, onPick, onClose }) => {
  const { t } = useTranslation();
  const go = (section: string) => {
    onClose();
    openGameBuilds(section);
  };
  return (
    <>
      <div className="pz-label px-2.5 pt-2 pb-1 text-[10px] font-bold text-emerald-300 uppercase tracking-wider font-mono border-t border-slate-800/80 mt-1">{t('builds.picker.section')}</div>
      {selectorShown(view) && view.choices.map((c) => {
        const frozen = view.frozen.find((f) => c.key === `frozen:${f.dir}`);
        const behind = frozen?.behind_build ? (frozen.behind_version ?? t('builds.buildId', { id: frozen.behind_build })) : null;
        return (
          <div key={c.key} className={`rounded-lg border ${chosen?.key === c.key ? 'bg-slate-800/80 border-emerald-700/60' : 'border-transparent hover:bg-slate-800/50'}`}>
            <button type="button" onClick={() => onPick(c.key)} className="w-full text-left p-2.5 flex items-start gap-2.5 cursor-pointer">
              <Layers className={`w-4 h-4 mt-0.5 shrink-0 ${isStable(c.branch) ? 'text-emerald-300' : 'text-amber-300'}`} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-slate-200">{choiceLabel(c, t)}</div>
                <p className="pz-quiet text-[10px] text-slate-400 leading-tight">{c.data === 'normal' ? t('builds.data.normal') : t('builds.data.ownShort')}</p>
                {behind && <p className="text-[10px] text-amber-300 leading-tight">{t('builds.frozen.behindShort', { now: behind })}</p>}
                {c.problem && <p className="text-[10px] text-amber-300 leading-tight">{problemText(c.problem, t)}</p>}
              </div>
              {chosen?.key === c.key && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
            </button>
            {branchKind(c.branch, c.data === 'prerelease') === 'pre' && view.ready_to && (
              <button type="button" onClick={() => go('ready')} className="hub-link text-[10px] px-9 pb-2 text-left cursor-pointer">{t('builds.picker.ready', { to: view.ready_to })}</button>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => go('')} className="w-full text-left px-2.5 py-1.5 text-[11px] text-sky-300 hover:underline cursor-pointer">{t('builds.picker.manage')}</button>
    </>
  );
};
