import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers } from 'lucide-react';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { TauriService } from '../../../services/tauri';
import { useChangeRevision } from '../../../services/changes';
import { useGameBuilds } from '../../builds/useGameBuilds';
import { useUpdateCycle } from './useUpdateCycle';
import { CycleApi } from './cycleApi';
import { GameCycles } from './GameCycles';

export const CycleSection: React.FC<{ paths: StudioPathsUI; nameOf?: (id: string) => string; cycle?: ReturnType<typeof useUpdateCycle> }> = ({ paths, nameOf, cycle: given }) => {
  const { t } = useTranslation();
  const changeRev = useChangeRevision(['mods']);
  const own = useUpdateCycle(paths, !given);
  const cycle = given ?? own;
  const { view: builds } = useGameBuilds(paths, true, 30000, 3000);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    void TauriService.brainOverview(paths).then((o) => setNames(o?.names ?? {}));
  }, [paths]);
  const readinessKnown = !!cycle.view?.readiness && !!cycle.view?.cycles.some((c) => c.kind === 'pre_release');
  const readCycle = cycle.read;
  useEffect(() => {
    if (!readinessKnown) return;
    void CycleApi.readiness(paths).then(() => readCycle()).catch(() => undefined);
  }, [readinessKnown, changeRev, paths, readCycle]);
  const onChanged = useCallback(() => void readCycle(), [readCycle]);
  const name = useCallback((id: string) => names[id] ?? nameOf?.(id) ?? id, [names, nameOf]);
  if (!cycle.view || cycle.view.cycles.length === 0) return null;
  return (
    <section data-object="cycles" aria-label={t('whatsNew.cycle.section.title')} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="pz-section-title text-sm font-bold text-slate-100 flex items-center gap-2"><Layers className="w-4 h-4 text-amber-300" aria-hidden="true" />{t('whatsNew.cycle.section.title')}</h2>
        <span className="pz-quiet text-[11px] text-slate-400">{t('whatsNew.cycle.section.blurb')}</span>
      </div>
      <GameCycles view={cycle.view} builds={builds} paths={paths} nameOf={name} onChanged={onChanged} />
    </section>
  );
};
