import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers } from 'lucide-react';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import type { GameBuildsView } from '../../builds/gameBuilds';
import { Cycle, CycleApi, CycleStep, CycleView } from './cycleApi';
import { currentStep, groups, progress, skipMark } from './cycle';
import { Stepper } from './Stepper';
import { PrepareStep } from './PrepareStep';
import { AfterStep } from './AfterStep';
import { SkipLine } from './SkipLine';
import { CYCLE_FOCUS_EVENT, cycleShown, wantedCycle } from './cycleFocus';
import { goTo } from '../../common/goTo';
import { cycleStepKey } from '../../../utils/diagNext';

const day = (secs: number, lang: string) => new Date(secs * 1000).toLocaleDateString(lang, { day: 'numeric', month: 'short' });

/** "42.24 pre-release is out" and the like, in the player's language. */
export const cycleTitle = (c: Cycle, t: (k: string, o?: Record<string, unknown>) => string) => t(`whatsNew.cycle.kind.${c.kind}`, { version: c.version ?? '?' });

/** What the pre-release's protective steps left for this stable: used, or what cannot be done and the next best thing. */
const ProtectNotes: React.FC<{ cycle: Cycle }> = ({ cycle }) => {
  const { t } = useTranslation();
  const notes = cycle.protected ?? [];
  if (notes.length === 0) return null;
  return (
    <div className="pz-card rounded-md border border-slate-800 bg-slate-950/40 p-3 flex flex-col gap-1 text-[11px]">
      <h4 className="text-xs font-bold text-slate-200">{t('whatsNew.cycle.protected.title')}</h4>
      {notes.map((n) => (
        <p key={n.step} className={n.state === 'used' ? 'text-emerald-300' : 'text-amber-300'}>
          {n.state === 'used'
            ? t(`whatsNew.cycle.protected.${n.step}.${n.step === 'ready' && !n.detail ? 'usedPlain' : 'used'}`, { detail: n.detail ?? '' })
            : t(`whatsNew.cycle.protected.${n.step}.none`)}
          {n.state === 'skipped' && <span className="text-slate-500"> {t('whatsNew.cycle.protected.skippedTag')}</span>}
        </p>
      ))}
    </div>
  );
};

const CycleCard: React.FC<{ cycle: Cycle; view: CycleView; builds: GameBuildsView | null; paths: StudioPathsUI; nameOf: (id: string) => string; onChanged: () => void; nextKey: string | null }> = ({ cycle, view, builds, paths, nameOf, onChanged, nextKey }) => {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const { protect, tryIt } = groups(cycle);
  const pre = cycle.kind === 'pre_release';
  const tryOpen = pre && cycle.try_it === 'open';
  // The optional steps are shown (and picked) only while the player tries the pre-release.
  const visible = pre && !tryOpen ? protect : cycle.steps;
  // Nothing is opened by itself once the protective part is done and the player is not trying it.
  const fallback = pre && cycle.done && !tryOpen ? null : (currentStep(cycle) ?? visible.find((s) => s.state !== 'done' && s.state !== 'skipped') ?? (pre ? null : visible[visible.length - 1]));
  const step: CycleStep | null = visible.find((s) => s.id === picked) ?? fallback;
  const p = progress(cycle);
  const mark = async (m: string, on = true) => {
    await CycleApi.mark(paths, cycle.key, m, on).catch(() => undefined);
    onChanged();
  };
  const label = (s: CycleStep) => ({ id: s.id, state: s.state, label: t(`whatsNew.cycle.step.${s.id}`), title: t(`whatsNew.cycle.why.${s.id}`) });
  return (
    <div data-cycle-key={cycle.key} className="pz-card pz-card-s border border-slate-700/80 bg-slate-900/70 p-4 flex flex-col gap-3 scroll-mt-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="pz-section-title text-sm font-semibold text-slate-100 flex items-center gap-2"><Layers className="w-4 h-4 text-amber-300" aria-hidden="true" />{cycleTitle(cycle, t)}</h3>
        <span className={`text-[11px] ${cycle.phase === 'protected' ? 'text-emerald-300' : 'text-slate-400'}`}>{t(`whatsNew.cycle.phase.${cycle.phase}`)}</span>
        {cycle.at > 0 && <span className="pz-quiet text-[11px] text-slate-500">{day(cycle.at, i18n.language)}</span>}
        <span className="pz-quiet ml-auto text-[11px] text-slate-400">{t('whatsNew.cycle.progress', { done: p.done, total: p.total })}</span>
      </div>
      {!pre && <ProtectNotes cycle={cycle} />}
      {pre && (
        <div className="flex flex-col gap-0.5">
          <h4 className="text-xs font-bold text-slate-200">{t('whatsNew.cycle.group.protect')}</h4>
          <p className="pz-quiet text-[11px] text-slate-400">{t('whatsNew.cycle.group.protectWhy')}</p>
        </div>
      )}
      <Stepper steps={protect.map(label)} onPick={setPicked} picked={step?.id ?? null} />
      {pre && cycle.done && <p className="text-[11px] text-emerald-300">{t('whatsNew.cycle.group.protectDone')}</p>}
      {step && !step.optional && nextKey === cycleStepKey(cycle, step.id) && <p className="pz-quiet text-[11px] text-ink-4">{t('diag.cycle.inNextStep')}</p>}
      {step && !step.optional && nextKey !== cycleStepKey(cycle, step.id) && (
        <StepDetail cycle={cycle} step={step} view={view} builds={builds} paths={paths} nameOf={nameOf} onChanged={onChanged} onSkip={(on) => mark(skipMark(step.id), on)} />
      )}
      {pre && (
        <div className="pz-card-flat rounded-md border border-dashed border-slate-700 p-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h4 className="text-xs font-bold text-slate-200">{t('whatsNew.cycle.group.try')}</h4>
            {cycle.try_it === 'hidden' && <span className="pz-quiet text-[11px] text-slate-500">{t('whatsNew.cycle.group.hidden')}</span>}
            <span className="ml-auto flex gap-2">
              {cycle.try_it !== 'open' && <Button size="sm" onClick={() => void mark('try')}>{cycle.try_it === 'hidden' ? t('whatsNew.cycle.action.showAgain') : t('whatsNew.cycle.action.tryIt')}</Button>}
              {cycle.try_it !== 'hidden' && <Button size="sm" kind="quiet" onClick={() => void mark('not_now')}>{t('whatsNew.cycle.action.notNow')}</Button>}
            </span>
          </div>
          {cycle.try_it === 'offered' && <p className="pz-quiet text-[11px] text-slate-400">{t('whatsNew.cycle.group.tryWhy')}</p>}
          {tryOpen && (
            <>
              <Stepper steps={tryIt.map(label)} onPick={setPicked} picked={step?.id ?? null} />
              {step?.optional && (
                <StepDetail cycle={cycle} step={step} view={view} builds={builds} paths={paths} nameOf={nameOf} onChanged={onChanged} onSkip={(on) => mark(skipMark(step.id), on)} />
              )}
            </>
          )}
        </div>
      )}
      {cycle.done && !pre && (
        <div><Button size="sm" kind="quiet" onClick={() => void mark('close')}>{t('whatsNew.cycle.action.close')}</Button></div>
      )}
    </div>
  );
};

/** One step's panel: what it is for, its one button, and "Skip this step" / "Undo". */
const StepDetail: React.FC<{ cycle: Cycle; step: CycleStep; view: CycleView; builds: GameBuildsView | null; paths: StudioPathsUI; nameOf: (id: string) => string; onChanged: () => void; onSkip: (on: boolean) => Promise<unknown> }> = ({ cycle, step, view, builds, paths, nameOf, onChanged, onSkip }) => {
  const { t } = useTranslation();
  return (
    <div data-object="cycle-step-detail" className="pz-card rounded-md border border-slate-800 bg-slate-950/40 p-3 flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-200">{t(`whatsNew.cycle.step.${step.id}`)}</h4>
      {step.state === 'skipped' ? (
        <p className="pz-quiet text-[11px] text-slate-400">{t(`whatsNew.cycle.why.${step.id}`)}</p>
      ) : cycle.kind === 'pre_release' ? (
        <PrepareStep step={step} view={view} builds={builds} paths={paths} nameOf={nameOf} onChanged={onChanged} />
      ) : (
        <AfterStep cycle={cycle} step={step} view={view} builds={builds} paths={paths} nameOf={nameOf} onChanged={onChanged} />
      )}
      <SkipLine state={step.state} meaning={t(`whatsNew.cycle.skipped.${step.id}`)} onSet={onSkip} />
    </div>
  );
};

/** Diagnostics' top: each game build event as a cycle of steps. Nothing shows without one. */
export const GameCycles: React.FC<{ view: CycleView | null; builds: GameBuildsView | null; paths: StudioPathsUI; nameOf: (id: string) => string; onChanged: () => void; nextKey?: string | null }> = ({ view, builds, paths, nameOf, onChanged, nextKey = null }) => {
  const box = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const on = () => setAsked((n) => n + 1);
    window.addEventListener(CYCLE_FOCUS_EVENT, on);
    return () => window.removeEventListener(CYCLE_FOCUS_EVENT, on);
  }, []);
  useEffect(() => {
    const key = wantedCycle();
    const card = key ? Array.from(box.current?.querySelectorAll<HTMLElement>('[data-cycle-key]') ?? []).find((el) => el.dataset.cycleKey === key) : null;
    if (!card) return;
    cycleShown();
    void goTo({ target: () => card });
  }, [view, asked]);
  if (!view || view.cycles.length === 0) return null;
  return (
    <div ref={box} className="flex flex-col gap-3">
      {view.cycles.map((c) => (
        <CycleCard key={c.key} cycle={c} view={view} builds={builds} paths={paths} nameOf={nameOf} onChanged={onChanged} nextKey={nextKey} />
      ))}
    </div>
  );
};
