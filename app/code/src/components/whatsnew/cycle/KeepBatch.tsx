import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { formatBytes } from '../../../utils/bytes';
import { errText } from '../../builds/buildsApi';
import { CycleApi, KeepPlan } from './cycleApi';
import { useJobs } from '../../../services/jobs';
import { ModItemList } from '../../mods/ModItem';

/** Keeps today's version of every active Workshop mod not kept yet: what, how much and where first. */
export const KeepBatch: React.FC<{ paths: StudioPathsUI; onDone: () => void }> = ({ paths, onDone }) => {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<KeepPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(false);
  // One job for the batch: its steps say which mod is being kept (also in the tray and Downloads).
  const job = useJobs().find((j) => j.kind === 'keep_versions' && j.state === 'running');
  const [failed, setFailed] = useState<string[]>([]);

  useEffect(() => {
    CycleApi.keepPlan(paths).then(setPlan).catch((e) => setError(errText(e)));
  }, [paths]);

  const go = async () => {
    if (!plan) return;
    const bad: string[] = [];
    setRun(true);
    try {
      const out = await invoke<{ kept: string[]; failed: [string, string][]; cancelled: boolean }>('keep_mod_versions_cmd', {
        paths,
        modIds: plan.items.map((i) => i.mod_ids[0]),
        title: String(plan.items.length),
      });
      const nameOf = (id: string) => plan.items.find((i) => i.mod_ids[0] === id)?.name ?? id;
      for (const [id, e] of out.failed) bad.push(t('whatsNew.cycle.keep.failed', { name: nameOf(id), error: e }));
    } catch (e) {
      bad.push(errText(e));
    }
    setRun(false);
    setFailed(bad);
    setPlan(await CycleApi.keepPlan(paths).catch(() => null));
    onDone();
  };

  if (error) return <p className="text-[11px] text-red-300">{error}</p>;
  if (!plan) return <p className="pz-quiet text-[11px] text-slate-500">{t('whatsNew.cycle.reading')}</p>;
  return (
    <div className="pz-body flex flex-col gap-1.5 text-[11px] text-slate-300">
      {plan.items.length === 0 ? (
        <p className="text-emerald-300">{t('whatsNew.cycle.keep.none')}</p>
      ) : (
        <>
          <p>{t('whatsNew.cycle.keep.plan', { count: plan.items.length, size: formatBytes(plan.total_bytes), folder: plan.folder, free: plan.free_bytes != null ? formatBytes(plan.free_bytes) : '?' })}</p>
          <ModItemList kind="cycle" label={t('modItem.mods', { count: plan.items.length })} items={plan.items.map((i) => ({ id: i.mod_ids[0], name: i.name }))} maxHeight="min(36vh, 300px)" />
          {run ? (
            <p className="text-sky-300">{job ? t('whatsNew.cycle.keep.progress', { done: Math.min(job.steps_done + 1, plan.items.length), total: plan.items.length, name: job.current }) : t('whatsNew.cycle.reading')}</p>
          ) : (
            <div>
              <Button size="sm" kind="primary" onClick={() => void go()}>{t('whatsNew.cycle.keep.go', { count: plan.items.length, size: formatBytes(plan.total_bytes) })}</Button>
            </div>
          )}
        </>
      )}
      {failed.map((f) => <p key={f} className="text-red-300">{f}</p>)}
    </div>
  );
};
