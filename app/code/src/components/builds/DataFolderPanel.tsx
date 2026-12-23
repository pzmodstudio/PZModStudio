import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, RotateCcw, HardDrive } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi, errText } from './buildsApi';
import { ChipList, Clamp } from '../common/Condensed';
import { DataDirPlan, GameBuildsView, problemText } from './gameBuilds';
import { formatBytes } from '../../utils/bytes';
import { CopyExplainer } from '../copies/CopyExplainer';

/** The pre-release's own data folder: where, its size, its list and the local mods it carries, before it is made. */
/** A line saying what the list is and how many, the mods under it as chips. */
const NamedList: React.FC<{ head: string; names: string[]; className?: string; chipClass?: string }> = ({ head, names, className = '', chipClass }) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    <span>{head}</span>
    <ChipList items={names.map((n) => ({ key: n, label: n }))} chipClass={chipClass} />
  </div>
);

export const DataFolderPanel: React.FC<{ paths: StudioPathsUI; view: GameBuildsView; onChanged: () => void }> = ({ paths, view, onChanged }) => {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<DataDirPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [worlds, setWorlds] = useState<string[]>([]);
  const [world, setWorld] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => {
    let current = true;
    setWorlds([]);
    setWorld('');
    setCopied('');
    if (plan?.prepared && !plan.problem) {
      void BuildsApi.previewSaves(paths, plan.dir, null).then(items => {
        if (current) setWorlds(items);
      }).catch(e => { if (current) setError(problemText(errText(e), t)); });
    }
    return () => { current = false; };
  }, [paths, plan, t]);

  const copyWorld = async () => {
    if (!plan || !world || busy) return;
    setBusy(true);
    setError(null);
    setCopied('');
    try {
      const [name] = await BuildsApi.previewSaves(paths, plan.dir, world);
      setCopied(name);
      setWorld('');
    } catch (e) {
      setError(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  const look = useCallback(async (dir: string | null) => {
    setError(null);
    try {
      setPlan(await BuildsApi.dataPlan(paths, dir));
    } catch (e) {
      setError(problemText(errText(e), t));
    }
  }, [paths, t]);
  useEffect(() => {
    void look(null);
  }, [look]);

  const make = async () => {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      setPlan(await BuildsApi.dataCreate(paths, plan.dir));
      setDone(true);
      onChanged();
    } catch (e) {
      setError(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  const count = (a: string) => plan?.carry.filter((c) => c.action === a) ?? [];
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" /> {t('builds.data.title')}</h4>
      <Clamp className="text-[11px] text-slate-400 leading-relaxed">{t('builds.data.blurb')}</Clamp>
      <CopyExplainer paths={paths} kind="prerelease" />
      {!plan && !error && <p className="pz-quiet text-[11px] text-slate-500">{t('builds.reading')}</p>}
      {plan && (
        <div className="pz-body pz-card border border-slate-700 bg-slate-950/60 p-3 flex flex-col gap-1.5 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400">{t('builds.data.where')}</span>
            <span className="font-mono text-slate-100 break-all">{plan.dir}</span>
            {!plan.prepared && (
              <Button size="sm" onClick={() => void TauriService.pickFolder(plan.dir).then((d) => d && void look(d))}>
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('builds.freeze.pick')}
              </Button>
            )}
            {!plan.prepared && plan.dir !== plan.default_dir && <Button size="sm" kind="quiet" onClick={() => void look(plan.default_dir)}><RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('builds.freeze.default')}</Button>}
          </div>
          {/* Only the Studio's own folder is measured; for a new one, what making it takes. */}
          <p>
            {plan.prepared ? t('builds.data.sizeNow', { size: formatBytes(plan.size_now) }) : plan.exists ? t('builds.data.empty') : t('builds.data.new')}
            {!plan.prepared && !plan.problem && <> {t('builds.data.willTake', { size: formatBytes(plan.copy_bytes) })}</>}
            {' '}{t('builds.data.free', { free: plan.free_bytes == null ? '?' : formatBytes(plan.free_bytes) })}
          </p>
          <p>{t('builds.data.list', { count: plan.mods.length })}</p>
          {/* Each list: one line saying what and how many, then the mods as chips ("+N more"). */}
          {plan.left_out.length > 0 && (
            <NamedList head={t('builds.data.leftOutHead', { count: plan.left_out.length })} names={plan.left_out} className="text-amber-300" chipClass="border-amber-800/60 text-amber-200" />
          )}
          {count('link').length > 0 && <NamedList head={t('builds.data.linkHead', { count: count('link').length })} names={count('link').map((c) => c.mod_id)} />}
          {count('copy').length > 0 && <NamedList head={t('builds.data.copyHead', { count: count('copy').length, size: formatBytes(plan.copy_bytes) })} names={count('copy').map((c) => c.mod_id)} />}
          {count('skip_compat').length > 0 && <NamedList head={t('builds.data.skipCompatHead', { count: count('skip_compat').length })} names={count('skip_compat').map((c) => c.mod_id)} className="text-slate-400" />}
          {count('kept').length > 0 && <p className="text-slate-400">{t('builds.data.kept', { count: count('kept').length })}</p>}
          <p className="text-slate-400">{t('builds.data.saves')}</p>
          {plan.prepared && !plan.problem && <div className="flex flex-wrap gap-2 items-center">
            <select className="pz-input pz-field max-w-full text-xs" aria-label={t('settings.copyPreview')} value={world} disabled={busy} onChange={e => { setWorld(e.target.value); setCopied(''); }}>
              <option value="">{t('settings.chooseWorld')}</option>
              {worlds.map(id => <option key={id} value={id}>{id}</option>)}
            </select>
            <Button size="sm" disabled={busy || !world || view.game_running} onClick={() => void copyWorld()}>{t('settings.copyPreview')}</Button>
            {copied && <p role="status" className="text-ink-2">{t('settings.copiedWorld', { name: copied })}</p>}
          </div>}
          {plan.problem && <p className="text-amber-300">{problemText(plan.problem, t)}</p>}
          {plan.instead && (
            <div>
              <Button size="sm" onClick={() => void look(plan.instead ?? null)}>{t('builds.data.useInstead', { dir: plan.instead })}</Button>
            </div>
          )}
          <div>
            <Button size="sm" kind="primary" onClick={() => void make()} disabled={busy || !!plan.problem || view.game_running}>
              {plan.prepared ? t('builds.data.update') : t('builds.data.make')}
            </Button>
          </div>
          {done && <p className="text-emerald-300">{t('builds.data.done')}</p>}
        </div>
      )}
      {error && <p className="text-[11px] text-red-300">{error}</p>}
    </section>
  );
};
