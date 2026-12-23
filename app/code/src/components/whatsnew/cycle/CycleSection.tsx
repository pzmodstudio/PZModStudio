import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import type { GameBuildsView } from '../../builds/gameBuilds';
import { sharedBrainOverview } from '../../../services/brainShared';
import { useChangeRevision } from '../../../services/changes';
import { useGameBuilds } from '../../builds/useGameBuilds';
import { useUpdateCycle } from './useUpdateCycle';
import { CycleApi } from './cycleApi';
import { GameCycles, cycleTitle } from './GameCycles';
import { progress } from './cycle';
import { CYCLE_FOCUS_EVENT, wantedCycle } from './cycleFocus';

export const CycleSection: React.FC<{ paths: StudioPathsUI; nameOf?: (id: string) => string; cycle?: ReturnType<typeof useUpdateCycle>; builds?: GameBuildsView | null; nextKey?: string | null }> = ({ paths, nameOf, cycle: given, builds: givenBuilds, nextKey = null }) => {
  const { t } = useTranslation();
  const changeRev = useChangeRevision(['mods']);
  const own = useUpdateCycle(paths, !given);
  const cycle = given ?? own;
  const ownBuilds = useGameBuilds(paths, givenBuilds === undefined, 30000, 3000);
  const builds = givenBuilds !== undefined ? givenBuilds : ownBuilds.view;
  const [open, setOpen] = useState(() => !!wantedCycle());
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CYCLE_FOCUS_EVENT, on);
    return () => window.removeEventListener(CYCLE_FOCUS_EVENT, on);
  }, []);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    void sharedBrainOverview(paths).then((o) => setNames(o?.names ?? {}));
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
  const Chevron = open ? ChevronDown : ChevronRight;
  const summary = cycle.view.cycles.map((c) => `${cycleTitle(c, t)} · ${t('whatsNew.cycle.progress', progress(c))}`).join('; ');
  return (
    <section data-object="cycles" aria-label={t('whatsNew.cycle.section.title')} className="flex flex-col gap-2">
      <button type="button" data-tone="neutral" aria-expanded={open} onClick={() => setOpen(!open)} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-left cursor-pointer">
        <span className="pz-section-title text-sm font-bold text-ink-1 flex items-center gap-2">
          <Chevron className="w-4 h-4 text-ink-4" aria-hidden="true" />
          <Layers className="w-4 h-4 text-warn-300" aria-hidden="true" />
          {t('diag.cycle.allSteps')}
        </span>
        <span className="pz-quiet text-[11px] text-ink-4">{summary}</span>
      </button>
      {open && <GameCycles view={cycle.view} builds={builds} paths={paths} nameOf={name} onChanged={onChanged} nextKey={nextKey} />}
    </section>
  );
};
