import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { protectionWords } from './protection';
import { Snowflake, FolderOpen, RotateCcw } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService, reportNotice } from '../../services/tauri';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi, errText } from './buildsApi';
import { FreezePlanView, FrozenView, GameBuildsView, freezeOptions, isStable, problemText, openGameBuilds } from './gameBuilds';
import { formatBytes } from '../../utils/bytes';
import { CopyExplainer } from '../copies/CopyExplainer';
import { buildGoals } from './buildGoals';
import { ask } from '../common/ask';

const FrozenRow: React.FC<{ paths: StudioPathsUI; f: FrozenView; view: GameBuildsView; onChanged: () => void; onRefresh: () => void }> = ({ paths, f, view, onChanged, onRefresh }) => {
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
    if (!(await ask({ body: t('builds.frozen.removeConfirm', { version: f.version, size: formatBytes(f.total_bytes - f.linked_bytes), dir: f.dir }), danger: true }))) return;
    try {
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
        <span>{f.linked_bytes > 0 ? t('builds.frozen.sizeLinked', { size: formatBytes(f.total_bytes - f.linked_bytes), shared: formatBytes(f.linked_bytes) }) : t('builds.frozen.size', { size: formatBytes(f.total_bytes) })}</span>
      </div>
      <details>
        <summary className="cursor-pointer text-ink-3">{t('fz.details')}</summary>
        <p className="font-mono text-[11px] text-ink-3 break-all">{f.dir}</p>
      </details>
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

/** "Freeze my stable": where, how much (all, or with hardlinks) and the free space first; then a button. */
export const FreezePanel: React.FC<{ paths: StudioPathsUI; view: GameBuildsView; onChanged: () => void }> = ({ paths, view, onChanged }) => {
  const { t, i18n } = useTranslation();
  const [plan, setPlan] = useState<FreezePlanView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'full' | 'linked' | null>(null);
  const job = view.freeze;
  const steamStable = isStable(view.steam?.mounted_branch ?? 'public');

  const look = async (dest: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const p = await BuildsApi.freezePlan(paths, dest);
      setPlan(p);
      setMode(freezeOptions(p).recommended);
    } catch (e) {
      setError(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };
  const pick = async () => {
    const chosen = await TauriService.pickFolder(plan?.dest);
    if (!chosen) return;
    const sep = chosen.includes('\\') ? '\\' : '/';
    void look(`${chosen.replace(/[\\/]+$/, '')}${sep}${plan?.version ?? 'game'}`);
  };
  const start = async () => {
    if (!plan || !mode) return;
    setError(null);
    try {
      await BuildsApi.freezeStart(paths, plan.dest, mode === 'linked', plan.build_id ?? '');
      setPlan(null);
      onChanged();
    } catch (e) {
      setError(problemText(errText(e), t));
    }
  };

  const opts = plan ? freezeOptions(plan) : null;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5"><Snowflake className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" /> {steamStable ? t('builds.freeze.title') : buildGoals(i18n.language).freeze}</h4>
      <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t('builds.freeze.blurb')}</p>
      <details className="space-y-1">
        <summary className="cursor-pointer text-xs text-ink-2">{buildGoals(i18n.language).help}</summary>
        <CopyExplainer paths={paths} kind="frozen" />
      </details>
      {view.frozen.map((f) => <FrozenRow key={f.dir} paths={paths} f={f} view={view} onChanged={onChanged} onRefresh={() => void look(null)} />)}
      {job?.running && (
        <div className="pz-card border border-sky-800/60 bg-sky-950/30 p-2.5 flex flex-col gap-1.5 text-[11px] text-sky-100">
          <span>{t('builds.freeze.copying', { version: job.version, done: job.files_done, total: job.files_total })}</span>
          <progress className="w-full" max={job.bytes_total || 1} value={job.bytes_done} />
          <span className="font-mono text-[10px] text-slate-400 truncate">{job.current}</span>
          <Button size="sm" onClick={() => void BuildsApi.freezeCancel().then(onChanged)}>{t('builds.freeze.cancel')}</Button>
        </div>
      )}
      {job && !job.running && job.phase === 'error' && <p className="text-[11px] text-red-300">{t('builds.freeze.failed', { error: job.error?.startsWith('steam_updating') ? protectionWords(i18n.language).changed : job.error ?? '' })}</p>}
      {job?.phase === 'done' && !plan && <Button size="sm" onClick={()=>openGameBuilds('sessions')}>{protectionWords(i18n.language).session}</Button>}
      {job && !job.running && job.phase === 'cancelled' && <p className="pz-quiet text-[11px] text-slate-400">{t('builds.freeze.cancelled')}</p>}
      {job && !job.running && job.phase === 'done' && job.link_fallbacks > 0 && <p className="text-[11px] text-amber-300">{t('builds.freeze.fallbacks', { count: job.link_fallbacks })}</p>}

      {!job?.running && !plan && (
        <div>
          <Button size="sm" kind="primary" onClick={() => void look(null)} disabled={busy || view.game_running}>
            {steamStable ? t('builds.freeze.start', { version: view.installed_version ?? '' }) : t('builds.freeze.startOther', { version: view.installed_version ?? '' })}
          </Button>
          {view.game_running && <span className="pz-quiet ml-2 text-[11px] text-slate-400">{t('builds.problem.game_running')}</span>}
        </div>
      )}

      {plan && opts && (
        <div className="pz-body pz-card border border-slate-700 bg-slate-950/60 p-3 flex flex-col gap-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400">{t('builds.freeze.where')}</span>
            <span className="font-mono text-slate-100 break-all">{plan.dest}</span>
            <Button size="sm" onClick={() => void pick()}><FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('builds.freeze.pick')}</Button>
            {plan.dest !== plan.default_dest && <Button size="sm" kind="quiet" onClick={() => void look(null)}><RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('builds.freeze.default')}</Button>}
          </div>
          <p>{t('builds.freeze.measured', { files: plan.file_count, size: formatBytes(plan.total_bytes), free: plan.free_bytes == null ? '?' : formatBytes(plan.free_bytes) })}</p>
          <label className={`flex items-start gap-2 ${opts.fitsFull ? '' : 'opacity-60'}`}>
            <input type="radio" name="freeze-mode" checked={mode === 'full'} disabled={!opts.fitsFull} onChange={() => setMode('full')} />
            <span>{t('builds.freeze.full', { size: formatBytes(opts.full) })}{opts.recommended === 'full' && <b className="ml-1 text-emerald-300">{t('builds.freeze.best')}</b>}{!opts.fitsFull && <> — {t('builds.freeze.noRoom')}</>}</span>
          </label>
          <label className={`flex items-start gap-2 ${opts.linked != null && opts.fitsLinked ? '' : 'opacity-60'}`}>
            <input type="radio" name="freeze-mode" checked={mode === 'linked'} disabled={opts.linked == null || !opts.fitsLinked} onChange={() => setMode('linked')} />
            <span>
              {opts.linked != null ? t('builds.freeze.linked', { size: formatBytes(opts.linked) }) : t('builds.freeze.linkedOtherDrive')}
              {opts.recommended === 'linked' && <b className="ml-1 text-emerald-300">{t('builds.freeze.best')}</b>}
            </span>
          </label>
          {!plan.has_steam_appid && <p className="text-amber-300">{t('builds.freeze.appidAdded')}</p>}
          {plan.problem && <p className="text-amber-300">{problemText(plan.problem, t)}</p>}
          {!opts.recommended && !plan.problem && <p className="text-amber-300">{t('builds.freeze.noRoomAny')}</p>}
          <div className="flex gap-2">
            <Button size="sm" kind="primary" onClick={() => void start()} disabled={!mode || !!plan.problem}>{t('builds.freeze.go')}</Button>
            <Button size="sm" kind="quiet" onClick={() => setPlan(null)}>{t('builds.freeze.notNow')}</Button>
          </div>
        </div>
      )}
      {error && <p className="text-[11px] text-red-300">{error}</p>}
    </section>
  );
};
