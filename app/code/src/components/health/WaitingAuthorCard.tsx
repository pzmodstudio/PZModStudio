import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { CatalogModSummary } from '../../types';
import type { WaitCard } from '../../utils/diagGroups';
import { alternateWorkshopCopy, freezeNoticeKey, frozenToPlay } from '../../utils/diagGroups';
import { useGameBuilds } from '../builds/useGameBuilds';
import { MoreDetails } from '../common/MoreDetails';
import { STATE_STYLE } from '../../utils/issueState';
import { STATE_TONE } from '../../theme/ui-browse';
import { frozenNotice } from './frozenNotice';

export const OPEN_PLAY_MENU_EVENT = 'pzms-open-play-menu';

const FrozenSuggestion = ({ storageKey, version, labels }: { storageKey: string; version: string; labels: ReturnType<typeof frozenNotice> }) => {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setHidden(!hidden);
    try {
      if (hidden) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, '1');
    } catch {
      return;
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 mt-1">
      {!hidden && <>
        <span className="pz-body text-xs text-ink-3 w-full">{labels.option}</span>
        <button type="button" data-tone="go" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_PLAY_MENU_EVENT))} className="pz-btn pz-go-s px-2.5 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer">
          {labels.play.replace('{version}', version)}
        </button>
      </>}
      <button type="button" data-tone="neutral" aria-expanded={!hidden} onClick={toggle} className="pz-btn pz-pill-s px-2 py-1 text-xs text-slate-300 cursor-pointer">
        {hidden ? labels.show : labels.hide}
      </button>
    </div>
  );
};

export const WaitingAuthorCard: React.FC<{ paths: StudioPathsUI; wait: WaitCard; nameOf: (id: string) => string; profileId?: string | null; recheck?: React.ReactNode; catalog?: CatalogModSummary[] }> = ({ paths, wait, nameOf, profileId = null, recheck, catalog = [] }) => {
  const { t, i18n } = useTranslation();
  const labels = frozenNotice(i18n.language);
  const alternate = alternateWorkshopCopy(wait, catalog);
  const offerFrozen = !alternate && !wait.staleCopy;
  const { view } = useGameBuilds(paths, offerFrozen, 60000, 60000);
  const frozen = offerFrozen && frozenToPlay(wait, view?.frozen ?? []);
  const storageKey = frozen ? freezeNoticeKey(profileId, paths.user_zomboid_dir, wait, frozen.version) : '';
  const style = STATE_STYLE.info;
  const unique = [...new Set(wait.dependents.map(i => i.mod_id ?? ''))];
  const count = unique.length;
  const names = unique.map(id => nameOf(id));
  return (
    <div data-object="waiting-author" data-state="info" className={`pz-card pz-card-s ${STATE_TONE.info} flex items-start gap-3 p-3 border ${style.card}`}>
      <Info className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className={`pz-label pz-stamp-s self-start text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{labels.title}</span>
        <div className="pz-body text-[13px] font-bold text-ink-1">{wait.name}</div>
        <div className="pz-body text-xs text-slate-300 leading-relaxed">{labels.range.replace('{max}', wait.max).replace('{build}', wait.build).replace('{count}', String(count))}</div>
        {alternate && <div className="pz-body text-xs leading-relaxed">{labels.alternate} <strong>{alternate.name}</strong></div>}
        {wait.staleCopy && <div className="pz-body text-xs font-bold leading-relaxed">{labels.stale}</div>}
        {offerFrozen && <div className="pz-body text-xs leading-relaxed">{labels.watch}</div>}
        <div className="pz-quiet text-[11px] text-ink-4">
          {names.slice(0, 8).join(', ')}
          {count > 8 && ` ${t('health.group.andMore', { count: count - 8 })}`}
        </div>
        {frozen && <FrozenSuggestion key={storageKey} storageKey={storageKey} version={frozen.version} labels={labels} />}
        <MoreDetails>{[`${nameOf(wait.modId)} (${wait.modId}): versionMin=${wait.min} versionMax=${wait.max}`, ...(alternate ? [alternate.root_dir] : []), ...wait.dependents.map((i) => `${nameOf(i.mod_id ?? '')} (${i.mod_id})`)].join('\n')}</MoreDetails>
      </div>
      {recheck}
    </div>
  );
};
