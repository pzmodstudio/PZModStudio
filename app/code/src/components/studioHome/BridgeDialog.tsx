import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderOpen, Link2, Loader2, X } from 'lucide-react';
import { Button } from '../../theme/ui';
import { useModeText } from '../../hooks/useModeText';
import { TauriService } from '../../services/tauri';
import { mediaSize } from '../../services/media';
import { useJobs } from '../../services/jobs';
import { problemOf } from '../../services/studioHome';
import { BridgePlan, BridgeStatus, ZomboidBridgeService } from '../../services/zomboidBridge';
import { jobAmount, jobProgress } from '../../utils/jobs';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoreDetails } from '../common/MoreDetails';
import { BridgeExplain } from './BridgeExplain';
import { MoveDoneOpen } from './MoveDoneOpen';

const PROBLEMS = ['game_running', 'space', 'exists', 'inside', 'bridged', 'missing', 'unfinished', 'in_use', 'busy', 'stopped', 'leftover', 'changed', 'nothing'];

export const BridgeProblem: React.FC<{ text: string | null | undefined }> = ({ text }) => {
  const { tm } = useModeText();
  const p = problemOf(text);
  if (!p) return null;
  return (
    <div role="alert" className="text-[11px]">
      <p className="flex items-start gap-2 font-semibold">
        <AlertTriangle className="w-3.5 h-3.5 mt-px text-amber-500 shrink-0" aria-hidden="true" />
        {PROBLEMS.includes(p.code) ? tm(`bridge.problem.${p.code}`) : p.detail}
      </p>
      {PROBLEMS.includes(p.code) && <MoreDetails>{p.detail}</MoreDetails>}
    </div>
  );
};

export const BridgeDialog: React.FC<{ paths: StudioPathsUI; base?: string | null; onClose: () => void }> = ({ paths, base, onClose }) => {
  const { tm, t } = useModeText();
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [chosen, setChosen] = useState<string>(base ?? '');
  const [plan, setPlan] = useState<BridgePlan | null>(null);
  const [phase, setPhase] = useState<'choose' | 'moving' | 'done'>('choose');
  const [error, setError] = useState<string | null>(null);
  const since = useRef(0);
  const jobs = useJobs();

  useEffect(() => {
    void ZomboidBridgeService.status(paths).then((s) => {
      setStatus(s);
      setChosen((c) => c || s.studio_home || '');
    }, () => undefined);
  }, [paths]);

  useEffect(() => {
    if (!chosen) return;
    let live = true;
    setPlan(null);
    void ZomboidBridgeService.plan(paths, chosen).then((p) => live && setPlan(p), (e) => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, [chosen, paths]);

  const pick = async () => {
    const folder = await TauriService.pickFolder(chosen || undefined);
    if (folder) {
      setError(null);
      setChosen(folder);
    }
  };

  const go = async () => {
    setError(null);
    since.current = Math.floor(Date.now() / 1000) - 2;
    setPhase('moving');
    try {
      await ZomboidBridgeService.move(paths, chosen);
      setPhase('done');
    } catch (e) {
      setError(String(e));
      setPhase('choose');
    }
  };

  const job = jobs.find((j) => j.kind === 'zomboid_bridge' && j.started >= since.current) ?? null;
  const progress = job ? jobProgress(job) : null;
  const canGo = phase === 'choose' && !!plan && !plan.problem && !!chosen;
  const quiet = 'pz-quiet opacity-80';

  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={tm('bridge.title')} data-tone="neutral" className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-2xl p-5 flex flex-col gap-3 max-h-[88vh] overflow-y-auto text-[11px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-400" aria-hidden="true" /> {tm('bridge.title')}
            </h3>
            <p className={`${quiet} mt-1`}>{tm('bridge.lead')}</p>
          </div>
          <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100 p-1 cursor-pointer" aria-label={t('studioHome.close')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {phase === 'done' ? (
          <>
            <p className="flex items-center gap-2 font-semibold text-[12px]">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" /> {tm('bridge.done')}
            </p>
            <MoveDoneOpen job={job} />
          </>
        ) : phase === 'moving' ? (
          <section role="status" aria-live="polite" className="flex flex-col gap-2">
            <p className="font-semibold">{tm('bridge.moving')}</p>
            <div className="h-2 rounded bg-slate-800 overflow-hidden">
              <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
            </div>
            {job && <p className={quiet}>{jobAmount(job, t)}</p>}
          </section>
        ) : (
          <>
            <p className="font-semibold">{tm('bridge.closeFirst')}</p>
            <div className="flex flex-wrap items-center gap-2">
              {status?.studio_home && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={chosen === status.studio_home} onChange={() => setChosen(status.studio_home ?? '')} />
                  {tm('bridge.useHome')}
                </label>
              )}
              <Button kind="quiet" size="sm" onClick={() => void pick()}>
                <FolderOpen className="w-3 h-3" aria-hidden="true" /> {tm('bridge.pick')}
              </Button>
            </div>
            {chosen && !plan && !error && (
              <p className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {tm('bridge.measuring')}
              </p>
            )}
            {plan && (
              <section className="flex flex-col gap-1">
                <p className="font-semibold">{tm('bridge.size', { size: mediaSize(plan.bytes) || '0 KB', count: plan.files })}</p>
                <p>{tm(plan.same_drive ? 'bridge.sameDrive' : 'bridge.otherDrive')}</p>
                {plan.free_bytes != null && <p className={quiet}>{tm('bridge.room', { free: mediaSize(plan.free_bytes), drive: plan.drive })}</p>}
                {plan.links.length > 0 && <p className={quiet}>{tm('bridge.links', { count: plan.links.length })}</p>}
                <MoreDetails label={tm('bridge.pathsTitle')}>
                  {`${plan.from}  →  ${plan.to}`}
                  {plan.links.map((l) => `\n${l.path}  →  ${l.target}`).join('')}
                </MoreDetails>
              </section>
            )}
            <BridgeProblem text={error ?? plan?.problem} />
            <BridgeExplain from={plan?.from} to={plan?.to} />
            <div className="flex justify-end gap-2">
              <Button kind="quiet" size="sm" onClick={onClose}>
                {t('studioHome.cancel')}
              </Button>
              <Button kind="primary" size="sm" disabled={!canGo} onClick={() => void go()}>
                <Link2 className="w-3 h-3" aria-hidden="true" /> {tm('bridge.go')}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
