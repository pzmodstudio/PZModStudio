import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi, errText } from './buildsApi';
import { FrozenView, GameBuildsView, isStable, problemText, size } from './gameBuilds';
import { ask } from '../common/ask';
import { reportNotice } from '../../services/tauri';

/** One frozen build: its age against Steam's branch, a check of the copy, refresh and removal. */
export const FrozenRow: React.FC<{ paths: StudioPathsUI; f: FrozenView; view: GameBuildsView; onChanged: () => void; onRefresh: () => void }> = ({ paths, f, view, onChanged, onRefresh }) => {
  const { t, i18n } = useTranslation();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const which = isStable(f.branch) ? t('builds.stable') : f.branch;
  const steamOnIt = (view.steam?.mounted_branch ?? '') === f.branch && !!view.steam?.ready;
  const behind = f.behind_build ? (f.behind_version ?? t('builds.buildId', { id: f.behind_build })) : null;

  const check = async () => {
    setBusy(true);
    try {
      const changed = await BuildsApi.check(f.dir);
      setNote(changed.length === 0 ? t('builds.frozen.checkOk') : t('builds.frozen.checkChanged', { count: changed.length, first: changed[0] }));
    } catch (e) {
      setNote(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await ask({ body: t('builds.frozen.removeConfirm', { version: f.version, size: size(f.total_bytes - f.linked_bytes), dir: f.dir }), danger: true }))) return;
    try {
      // Through the Studio's copies: the Recycle Bin, or the Studio's bin when it cannot take it.
      const went = await BuildsApi.remove(paths, f.dir);
      const name = t('builds.frozen.name', { which, version: f.version });
      if (went !== 'gone') reportNotice(went === 'recycle' ? t('copies.removed', { name }) : t('copies.movedToBin', { name }));
      onChanged();
    } catch (e) {
      setNote(problemText(errText(e), t));
    }
  };

  return (
    <div className="pz-body pz-card border border-slate-700/80 bg-slate-950/50 p-2.5 flex flex-col gap-1 text-[11px] text-slate-300">
      <div className="flex flex-wrap items-center gap-x-2">
        <b className="text-slate-100">{t('builds.frozen.name', { which, version: f.version })}</b>
        <span className="text-slate-500">{new Date(f.frozen_at * 1000).toLocaleDateString(i18n.language)}</span>
        <span>{f.linked_bytes > 0 ? t('builds.frozen.sizeLinked', { size: size(f.total_bytes - f.linked_bytes), shared: size(f.linked_bytes) }) : t('builds.frozen.size', { size: size(f.total_bytes) })}</span>
      </div>
      <span className="font-mono text-[10px] text-slate-500 break-all">{f.dir}</span>
      {behind && (
        <p className="text-amber-300">
          {t('builds.frozen.behind', { version: f.version, which, now: behind })}{' '}
          {steamOnIt ? t('builds.frozen.refreshHow') : t('builds.frozen.refreshLater', { which })}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mt-1">
        {behind && steamOnIt && <Button size="sm" onClick={onRefresh}>{t('builds.frozen.refresh')}</Button>}
        <Button size="sm" onClick={() => void check()} disabled={busy}>{busy ? t('builds.frozen.checking') : t('builds.frozen.check')}</Button>
        <Button size="sm" kind="quiet" onClick={() => void remove()} disabled={view.game_running}>{t('builds.frozen.remove')}</Button>
      </div>
      {note && <p className="text-slate-300">{note}</p>}
    </div>
  );
};
