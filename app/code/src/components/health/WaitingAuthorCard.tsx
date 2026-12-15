import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hourglass } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { WaitCard } from '../../utils/diagGroups';
import { buildAllowed } from '../../utils/diagGroups';
import { useGameBuilds } from '../builds/useGameBuilds';
import { MoreDetails } from '../common/MoreDetails';
import { STATE_STYLE } from '../../utils/issueState';
import { STATE_TONE } from '../../theme/ui-browse';

export const OPEN_PLAY_MENU_EVENT = 'pzms-open-play-menu';
const CHOICE_KEY = 'pz_wait_author_without';

const readChoices = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

export const choiceKey = (w: Pick<WaitCard, 'modId' | 'build' | 'max'>) => `${w.modId}|${w.build}|${w.max}`;

export const WaitingAuthorCard: React.FC<{ paths: StudioPathsUI; wait: WaitCard; nameOf: (id: string) => string }> = ({ paths, wait, nameOf }) => {
  const { t } = useTranslation();
  const { view } = useGameBuilds(paths, true, 60000, 60000);
  const [choices, setChoices] = useState<string[]>(readChoices);
  const key = choiceKey(wait);
  const chosen = choices.includes(key);
  const frozen = (view?.frozen ?? []).filter((f) => buildAllowed(f.version, wait.min, wait.max)).sort((a, b) => b.frozen_at - a.frozen_at)[0];
  const choose = (on: boolean) => {
    const next = on ? [...choices.filter((c) => c !== key), key] : choices.filter((c) => c !== key);
    setChoices(next);
    try {
      localStorage.setItem(CHOICE_KEY, JSON.stringify(next));
    } catch {
      return;
    }
  };
  const style = STATE_STYLE.recommended;
  const count = wait.dependents.length;
  const names = wait.dependents.map((i) => nameOf(i.mod_id ?? ''));
  return (
    <div data-object="waiting-author" data-state="optional" className={`pz-card pz-card-s ${STATE_TONE.recommended} flex items-start gap-3 p-3 border ${style.card}`}>
      <Hourglass className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className={`pz-label pz-stamp-s self-start text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t('diag.wait.word')}</span>
        <div className="pz-body text-[13px] font-bold text-slate-100">{t('diag.wait.title', { mod: wait.name, count, build: wait.build })}</div>
        <div className="pz-body text-xs text-slate-300 leading-relaxed">{t('diag.wait.body', { min: wait.min || '?', max: wait.max || '?', build: wait.build })}</div>
        <div className="pz-quiet text-[11px] text-slate-400">
          {names.slice(0, 8).join(', ')}
          {count > 8 && ` ${t('health.group.andMore', { count: count - 8 })}`}
        </div>
        {chosen ? (
          <div className="pz-body flex flex-wrap items-center gap-2 text-[11.5px] text-slate-200">
            <span>{t('diag.wait.chosen', { build: wait.build })}</span>
            <button type="button" data-tone="neutral" onClick={() => choose(false)} className="pz-btn pz-btn-quiet text-[11px] text-sky-300 hover:text-sky-200 underline cursor-pointer">
              {t('diag.wait.change')}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {frozen && (
              <button type="button" data-tone="go" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_PLAY_MENU_EVENT))} className="pz-btn pz-go-s px-2.5 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer">
                {t('diag.wait.frozen', { version: frozen.version })}
              </button>
            )}
            <button type="button" data-tone="neutral" onClick={() => choose(true)} className="pz-btn pz-pill-s px-2.5 py-1 rounded text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer">
              {t('diag.wait.without', { build: wait.build })}
            </button>
          </div>
        )}
        <MoreDetails>{[`${nameOf(wait.modId)} (${wait.modId}): versionMin=${wait.min} versionMax=${wait.max}`, ...wait.dependents.map((i) => `${nameOf(i.mod_id ?? '')} (${i.mod_id})`)].join('\n')}</MoreDetails>
      </div>
    </div>
  );
};
