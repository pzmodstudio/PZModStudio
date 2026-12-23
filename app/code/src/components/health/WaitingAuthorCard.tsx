import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hourglass } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { WaitCard } from '../../utils/diagGroups';
import { frozenToPlay } from '../../utils/diagGroups';
import { useGameBuilds } from '../builds/useGameBuilds';
import { MoreDetails } from '../common/MoreDetails';
import { STATE_STYLE } from '../../utils/issueState';
import { STATE_TONE } from '../../theme/ui-browse';

export const OPEN_PLAY_MENU_EVENT = 'pzms-open-play-menu';

export const WaitingAuthorCard: React.FC<{ paths: StudioPathsUI; wait: WaitCard; nameOf: (id: string) => string }> = ({ paths, wait, nameOf }) => {
  const { t } = useTranslation();
  const { view } = useGameBuilds(paths, true, 60000, 60000);
  const frozen = frozenToPlay(wait, view?.frozen ?? []);
  const style = STATE_STYLE.recommended;
  const count = wait.dependents.length;
  const names = wait.dependents.map((i) => nameOf(i.mod_id ?? ''));
  return (
    <div data-object="waiting-author" data-state="optional" className={`pz-card pz-card-s ${STATE_TONE.recommended} flex items-start gap-3 p-3 border ${style.card}`}>
      <Hourglass className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className={`pz-label pz-stamp-s self-start text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t('diag.wait.waiting')}</span>
        <div className="pz-body text-[13px] font-bold text-slate-100">{t('diag.wait.title', { mod: wait.name, count, build: wait.build })}</div>
        <div className="pz-body text-xs text-slate-300 leading-relaxed">{t('diag.wait.body', { min: wait.min || '?', max: wait.max || '?', build: wait.build })}</div>
        <div className="pz-body text-xs font-bold leading-relaxed">{t('diag.wait.nothing')}</div>
        <div className="pz-quiet text-[11px] text-slate-400">
          {names.slice(0, 8).join(', ')}
          {count > 8 && ` ${t('health.group.andMore', { count: count - 8 })}`}
        </div>
        {frozen && (
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <button type="button" data-tone="go" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_PLAY_MENU_EVENT))} className="pz-btn pz-go-s px-2.5 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer">
              {t('diag.wait.frozen', { version: frozen.version })}
            </button>
          </div>
        )}
        <MoreDetails>{[`${nameOf(wait.modId)} (${wait.modId}): versionMin=${wait.min} versionMax=${wait.max}`, ...wait.dependents.map((i) => `${nameOf(i.mod_id ?? '')} (${i.mod_id})`)].join('\n')}</MoreDetails>
      </div>
    </div>
  );
};
