import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Undo2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { useModeText } from '../../hooks/useModeText';
import { mediaSize } from '../../services/media';
import { useJobs } from '../../services/jobs';
import { BridgeBackPlan, ZomboidBridgeService } from '../../services/zomboidBridge';
import { jobAmount, jobProgress } from '../../utils/jobs';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoreDetails } from '../common/MoreDetails';
import { BackProblem, BackShell } from './BackShell';

const PROBLEMS = ['game_running', 'space', 'exists', 'missing', 'unfinished', 'in_use', 'busy', 'stopped', 'changed', 'no_bridge', 'leftover'];
const quiet = 'pz-quiet opacity-80';

export const BridgeBackDialog: React.FC<{ paths: StudioPathsUI; onClose: () => void }> = ({ paths, onClose }) => {
  const { tm, t } = useModeText();
  const [plan, setPlan] = useState<BridgeBackPlan | null>(null);
  const [phase, setPhase] = useState<'plan' | 'moving' | 'done'>('plan');
  const [error, setError] = useState<string | null>(null);
  const since = useRef(0);
  const jobs = useJobs();

  useEffect(() => {
    let live = true;
    void ZomboidBridgeService.backPlan(paths).then(
      (p) => live && setPlan(p),
      (e) => live && setError(String(e)),
    );
    return () => {
      live = false;
    };
  }, [paths]);

  const go = async () => {
    setError(null);
    since.current = Math.floor(Date.now() / 1000) - 2;
    setPhase('moving');
    try {
      await ZomboidBridgeService.bringBack(paths);
      setPhase('done');
    } catch (e) {
      setError(String(e));
      setPhase('plan');
    }
  };

  const job = jobs.find((j) => j.kind === 'zomboid_bridge' && j.started >= since.current) ?? null;
  const progress = job ? jobProgress(job) : null;
  const canGo = phase === 'plan' && !!plan && !plan.problem;

  return (
    <BackShell title={tm('bridge.back.title')} lead={tm('bridge.back.lead')} icon={<Undo2 className="w-4 h-4 text-sky-400" aria-hidden="true" />} onClose={onClose}>
      {phase === 'done' ? (
        <p className="flex items-center gap-2 font-semibold text-[12px]">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" /> {tm('bridge.back.done')}
        </p>
      ) : phase === 'moving' ? (
        <section role="status" aria-live="polite" className="flex flex-col gap-2">
          <p className="font-semibold">{tm('bridge.back.moving')}</p>
          <div className="h-2 rounded bg-slate-800 overflow-hidden">
            <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
          </div>
          {job && <p className={quiet}>{jobAmount(job, t)}</p>}
        </section>
      ) : (
        <>
          <p className="font-semibold">{tm('bridge.closeFirst')}</p>
          {!plan && !error && (
            <p className="flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {tm('bridge.measuring')}
            </p>
          )}
          {plan && !plan.problem?.startsWith('no_bridge') && (
            <section className="flex flex-col gap-1">
              <p className="font-semibold">{tm('bridge.size', { size: mediaSize(plan.bytes) || '0 KB', count: plan.files })}</p>
              <p>{tm(plan.same_drive ? 'bridge.sameDrive' : 'bridge.otherDrive')}</p>
              {plan.free_bytes != null && <p className={quiet}>{tm('bridge.room', { free: mediaSize(plan.free_bytes), drive: plan.drive })}</p>}
              {plan.links.length > 0 && <p className={quiet}>{tm('bridge.back.links', { count: plan.links.length })}</p>}
              <p className={quiet}>{tm('bridge.back.after')}</p>
              <MoreDetails label={tm('bridge.pathsTitle')}>
                {`${plan.data}  →  ${plan.place}`}
                {plan.links.map((l) => `\n${l.path}  →  ${l.target}`).join('')}
              </MoreDetails>
            </section>
          )}
          <BackProblem text={error ?? plan?.problem} prefix="bridge.back.problem" known={PROBLEMS} />
          <div className="flex justify-end gap-2">
            <Button kind="quiet" size="sm" onClick={onClose}>
              {t('studioHome.cancel')}
            </Button>
            <Button kind="primary" size="sm" disabled={!canGo} onClick={() => void go()}>
              <Undo2 className="w-3 h-3" aria-hidden="true" /> {tm('bridge.back.go')}
            </Button>
          </div>
        </>
      )}
    </BackShell>
  );
};
