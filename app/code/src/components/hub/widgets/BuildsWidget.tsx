import React from 'react';
import { useTranslation } from 'react-i18next';
import { GitBranch } from 'lucide-react';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { useGameBuilds } from '../../builds/useGameBuilds';
import { choiceLabel, isStable, openGameBuilds, switchStage } from '../../builds/gameBuilds';
import { formatBytes } from '../../../utils/bytes';
import { Muted } from './common';

/** Stable and pre-release side by side: the builds Play can start, how old a frozen one is, and the way in. */
export const BuildsWidget: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const { view } = useGameBuilds(paths, true, 60000, 3000);
  if (!view) return <Muted>{t('builds.reading')}</Muted>;
  const s = view.steam;
  const moving = s && s.updating ? switchStage(s, s.chosen_branch) : null;
  return (
    <div className="flex flex-col gap-2 text-xs">
      {view.choices.map((c) => (
        <p key={c.key} className="text-slate-200">
          {choiceLabel(c, t)} <span className="pz-quiet text-[11px] text-slate-400">— {c.data === 'normal' ? t('builds.data.normal') : t('builds.data.ownShort')}</span>
        </p>
      ))}
      {moving && <p className="text-amber-300">{moving.percent != null ? t('builds.switch.downloading', { percent: moving.percent, size: formatBytes(s?.bytes_to_download) }) : t('builds.switch.downloadingNoSize')}</p>}
      {view.frozen.filter((f) => f.behind_build).map((f) => (
        <p key={f.dir} className="text-amber-300">{t('builds.frozen.behind', { version: f.version, which: isStable(f.branch) ? t('builds.stable') : f.branch, now: f.behind_version ?? t('builds.buildId', { id: f.behind_build }) })}</p>
      ))}
      {view.pre_release_active && view.ready_to && <Muted>{t('builds.hub.pre', { version: view.ready_to })}</Muted>}
      {view.freeze?.running && <Muted>{t('builds.freeze.copying', { version: view.freeze.version, done: view.freeze.files_done, total: view.freeze.files_total })}</Muted>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => openGameBuilds('')}><GitBranch className="w-3.5 h-3.5" aria-hidden="true" />{t('builds.hub.open')}</Button>
        {view.ready_to && <Button size="sm" kind="quiet" onClick={() => openGameBuilds('ready')}>{t('builds.picker.ready', { to: view.ready_to })}</Button>}
      </div>
    </div>
  );
};
