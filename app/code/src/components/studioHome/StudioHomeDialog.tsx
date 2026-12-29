import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { protectionWords } from '../builds/protection';
import { AlertTriangle, CheckCircle2, FolderOpen, FolderTree, HardDrive, Loader2, RotateCcw, X } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { formatBytes } from '../../utils/bytes';
import { useJobs } from '../../services/jobs';
import { StudioHomeMeasure, StudioHomePlan, StudioHomeService, StudioHomeSuggestion, newerMeasure, problemOf, roomAfter } from '../../services/studioHome';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MeasureLine, MoveProgress } from './StudioHomeProgress';
import { StudioHomeDetails } from './StudioHomeDetails';
import { BRIDGE_AFTER_MOVE } from '../../services/zomboidBridge';
import { MoveDoneOpen } from './MoveDoneOpen';
import { useModeText } from '../../hooks/useModeText';
import { BridgeExplain } from './BridgeExplain';

type Layout = 'standard' | 'one';

const Option: React.FC<{ on: boolean; pick: () => void; title: string; text: string }> = ({ on, pick, title, text }) => (
  <label className={`flex items-start gap-2 px-2 py-1.5 rounded border cursor-pointer ${on ? 'border-emerald-500 bg-emerald-500/10' : 'border-current/20 hover:bg-current/5'}`}>
    <input type="radio" name="studio-layout" className="mt-0.5" checked={on} onChange={pick} />
    <span>
      <span className="font-semibold">{title}</span>
      <span className="block pz-quiet opacity-80">{text}</span>
    </span>
  </label>
);

const LayoutChoice: React.FC<{ layout: Layout; setLayout: (l: Layout) => void }> = ({ layout, setLayout }) => {
  const { tm } = useModeText();
  return (
    <section className="flex flex-col gap-1.5">
      <Option on={layout === 'standard'} pick={() => setLayout('standard')} title={tm('layout.standard')} text={tm('layout.standardText')} />
      <Option on={layout === 'one'} pick={() => setLayout('one')} title={tm('layout.oneFolder')} text={tm('layout.oneFolderText')} />
    </section>
  );
};

const BridgeTick: React.FC<{ on: boolean; set: (on: boolean) => void }> = ({ on, set }) => {
  const { tm } = useModeText();
  return (
    <section className="flex flex-col gap-1.5 border-t border-current/10 pt-2">
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={on} onChange={(e) => set(e.target.checked)} />
        <span>
          <span className="font-semibold">{tm('bridge.tick')}</span>
          <span className="block pz-quiet opacity-80">{tm('bridge.tickHint')}</span>
        </span>
      </label>
      {on && <BridgeExplain open={false} />}
    </section>
  );
};

export type StudioHomeMode = 'welcome' | 'move';

export const StudioHomeDialog: React.FC<{ paths: StudioPathsUI; mode: StudioHomeMode; initial?: string | null; onClose: () => void; onDeclined?: () => void }> = ({ paths, mode, initial, onClose, onDeclined }) => {
  const { t, i18n } = useTranslation();
  const [suggestions, setSuggestions] = useState<StudioHomeSuggestion[]>([]);
  const [chosen, setChosen] = useState<string>(initial ?? '');
  const [plan, setPlan] = useState<StudioHomePlan | null>(null);
  const [measure, setMeasure] = useState<StudioHomeMeasure | null>(null);
  const [phase, setPhase] = useState<'choose' | 'moving' | 'done'>('choose');
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>(mode === 'welcome' ? 'standard' : 'one');
  const [bridge, setBridge] = useState(false);
  const since = useRef(0);
  const jobs = useJobs();

  useEffect(() => {
    let live = true;
    void StudioHomeService.suggestions(paths).then(
      (list) => {
        if (!live) return;
        setSuggestions(list);
        if (!initial) setChosen((c) => c || list.find((s) => s.recommended)?.path || list[0]?.path || '');
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.user_zomboid_dir]);

  useEffect(() => {
    const off = StudioHomeService.onMeasure((m) => setMeasure((prev) => newerMeasure(prev, m))).catch(() => undefined);
    return () => void off.then((f) => f?.());
  }, []);

  useEffect(() => {
    if (!chosen) return;
    let live = true;
    setPlan(null);
    setMeasure(null);
    const timer = window.setTimeout(() => {
      void StudioHomeService.plan(paths, chosen).then(
        (p) => live && setPlan(p),
        () => live && setPlan(null),
      );
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, paths.user_zomboid_dir]);

  const pick = async () => {
    const folder = await TauriService.pickFolder(chosen || undefined);
    if (folder) setChosen(folder);
  };

  const go = async () => {
    setError(null);
    since.current = Math.floor(Date.now() / 1000) - 2;
    setPhase('moving');
    if (bridge) localStorage.setItem(BRIDGE_AFTER_MOVE, '1');
    else localStorage.removeItem(BRIDGE_AFTER_MOVE);
    try {
      await StudioHomeService.move(paths, chosen);
      setPhase('done');
    } catch (e) {
      localStorage.removeItem(BRIDGE_AFTER_MOVE);
      setError(String(e));
      setPhase('choose');
    }
  };

  const decline = async () => {
    await StudioHomeService.decline().catch(() => undefined);
    onDeclined?.();
    onClose();
  };

  const running = jobs.find((j) => j.kind === 'studio_home' && j.state === 'running') ?? null;
  const job = phase === 'moving' ? (jobs.find((j) => j.kind === 'studio_home' && j.started >= since.current) ?? null) : running;
  const moving = phase === 'moving' || !!running;
  const problem = problemOf(error ?? plan?.problem);
  const after = roomAfter(plan);
  const canGo = !moving && phase === 'choose' && !!plan && !plan.problem && !!chosen;
  const quiet = 'pz-quiet opacity-80';

  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t(`studioHome.title_${mode}`)} data-tone="neutral" className="pz-dialog pz-dialog-s bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-2xl p-5 flex flex-col gap-3 max-h-[88vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-emerald-500" aria-hidden="true" /> {t(`studioHome.title_${mode}`)}
            </h3>
            <p className={`${quiet} text-[11px] mt-1`}>{t(`studioHome.lead_${mode}`)}</p>
          </div>
          <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100 p-1 cursor-pointer" aria-label={t('studioHome.close')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {phase === 'done' ? (
          <div className="pz-body flex flex-col gap-3 text-[12px]">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" /> {t('studioHome.done', { folder: plan?.home ?? chosen })}
            </p>
            <p className={`${quiet} text-[11px]`}>{t('studioHome.doneNext')}</p>
            <MoveDoneOpen job={jobs.find((j) => j.kind === 'studio_home' && j.started >= since.current) ?? null} />
            <div className="flex justify-end">
              <Button kind="primary" size="sm" onClick={() => void StudioHomeService.restart()}>
                <RotateCcw className="w-3 h-3" aria-hidden="true" /> {t('studioHome.restart')}
              </Button>
            </div>
          </div>
        ) : moving ? (
          <div className="pz-body flex flex-col gap-3 text-[11px]">
            <p className="font-semibold">{t('studioHome.movingTo', { folder: job?.to || plan?.home || chosen })}</p>
            <MoveProgress job={job} />
            <div className="flex justify-end">
              <Button kind="quiet" size="sm" onClick={onClose}>
                {t('studioHome.close')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="pz-body flex flex-col gap-3 overflow-y-auto pr-1 text-[11px]">
            {mode === 'welcome' && <LayoutChoice layout={layout} setLayout={setLayout} />}
            {layout === 'one' && (
            <>
            <section className="flex flex-col gap-1.5">
              {suggestions.map((s) => (
                <label key={s.path} className={`flex items-center gap-2 px-2 py-1.5 rounded border cursor-pointer ${chosen === s.path ? 'border-emerald-500 bg-emerald-500/10' : 'border-current/20 hover:bg-current/5'}`}>
                  <input type="radio" name="studio-home" checked={chosen === s.path} onChange={() => setChosen(s.path)} />
                  <HardDrive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono font-semibold truncate flex-1">{s.path}</span>
                  <span className={`${quiet} shrink-0`}>{s.free_bytes != null ? t('studioHome.free', { size: formatBytes(s.free_bytes), drive: s.drive }) : s.drive}</span>
                  {s.recommended && <span className="font-semibold shrink-0">· {t('studioHome.recommended')}</span>}
                </label>
              ))}
              {!suggestions.some((s) => s.path === chosen) && chosen && (
                <div className="flex items-center gap-2 px-2 py-1.5 rounded border border-emerald-500 bg-emerald-500/10">
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono font-semibold truncate flex-1">{chosen}</span>
                </div>
              )}
              <div>
                <Button kind="quiet" size="sm" onClick={() => void pick()}>
                  <FolderOpen className="w-3 h-3" aria-hidden="true" /> {t('studioHome.pick')}
                </Button>
              </div>
              {plan && plan.home !== chosen && <p className={quiet}>{t('studioHome.inside', { folder: plan.home })}</p>}
            </section>

            {chosen && !plan && <MeasureLine measure={measure} />}
            {plan && (
              <section className="flex flex-col gap-0.5">
                {plan.files > 0 && <p className="font-semibold">{t('studioHome.movesTitle', { size: formatBytes(plan.bytes), count: plan.files })}</p>}
                <p className={quiet}>{plan.free_bytes != null ? t('studioHome.room', { drive: plan.drive, free: formatBytes(plan.free_bytes), after: formatBytes(after ?? 0) }) : plan.drive}</p>
              </section>
            )}

            {problem && (
              <p role="alert" className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 mt-px text-amber-500 shrink-0" aria-hidden="true" />
                {problem.code==='recovery' ? protectionWords(i18n.language).recovery(problem.detail) : t(`studioHome.problem_${problem.code}`, { defaultValue: problem.detail, detail: problem.detail })}
              </p>
            )}

            <StudioHomeDetails plan={plan} mode={mode} />
            <BridgeTick on={bridge} set={setBridge} />
            </>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {mode === 'welcome' && layout === 'standard' ? (
                <Button kind="primary" size="sm" onClick={() => void decline()}>
                  {t('layout.keepStandard')}
                </Button>
              ) : mode === 'welcome' ? (
                <Button kind="quiet" size="sm" onClick={() => void decline()}>
                  {t('studioHome.notNow')}
                </Button>
              ) : (
                <Button kind="quiet" size="sm" onClick={onClose}>
                  {t('studioHome.cancel')}
                </Button>
              )}
              {layout === 'one' && (
              <Button kind="primary" size="sm" disabled={!canGo} onClick={() => void go()}>
                {chosen && !plan ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <FolderTree className="w-3 h-3" aria-hidden="true" />}{' '}
                {chosen && !plan ? t('studioHome.waitMeasure') : t(mode === 'welcome' ? 'studioHome.make' : 'studioHome.move')}
              </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
