import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Check } from 'lucide-react';
import { Button } from '../../theme/ui';
import { BuildsApi } from './buildsApi';
import { GameBuildsView, isStable, preReleaseBranch, switchStage, size } from './gameBuilds';

/** The branch switch is done in Steam itself: the steps, and what Steam's record says meanwhile. */
export const SwitchGuide: React.FC<{ view: GameBuildsView }> = ({ view }) => {
  const { t } = useTranslation();
  const pre = preReleaseBranch(view.branches) ?? 'pre-release';
  const onPre = !isStable(view.steam?.mounted_branch ?? 'public');
  const wanted = onPre ? 'public' : pre;
  const st = switchStage(view.steam, wanted);
  const hasFrozenStable = view.frozen.some((f) => isStable(f.branch));
  const s = view.steam;
  const pick = onPre ? t('builds.switch.none') : pre;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5"><ArrowRightLeft className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" /> {onPre ? t('builds.switch.backTitle') : t('builds.switch.title', { branch: pre })}</h4>
      {!view.branches.length && <p className="pz-quiet text-[11px] text-slate-400">{t('builds.switch.namesUnknown')}</p>}
      <ol className="pz-body list-decimal pl-5 flex flex-col gap-1 text-[11px] text-slate-300 leading-relaxed">
        {!onPre && (
          <li>
            {hasFrozenStable ? <span className="text-emerald-300"><Check className="inline w-3 h-3" aria-hidden="true" /> {t('builds.switch.frozenOk')}</span> : <span className="text-amber-300">{t('builds.switch.freezeFirst')}</span>}
          </li>
        )}
        <li>
          {t('builds.switch.openSteam')}{' '}
          {view.steam_exe && <Button size="sm" onClick={() => void BuildsApi.openSteam()}>{t('builds.switch.openSteamButton')}</Button>}
        </li>
        <li>{t('builds.switch.properties')}</li>
        <li>{t('builds.switch.pick', { branch: pick })}</li>
        <li>
          {st.stage === 'not_chosen' && t('builds.switch.waiting')}
          {st.stage === 'downloading' && (st.percent != null
            ? t('builds.switch.downloading', { percent: st.percent, size: size(s?.bytes_to_download) })
            : t('builds.switch.downloadingNoSize'))}
          {st.stage === 'done' && <span className="text-emerald-300">{onPre ? t('builds.switch.doneStable') : t('builds.switch.donePre', { version: view.installed_version ?? '' })}</span>}
        </li>
      </ol>
      {s && <p className="text-[10px] text-slate-500 font-mono">{t('builds.switch.record', { chosen: s.chosen_branch, mounted: s.mounted_branch, build: s.build_id ?? '?' })}</p>}
    </section>
  );
};
