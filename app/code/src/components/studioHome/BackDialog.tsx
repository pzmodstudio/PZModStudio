import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FolderOpen, FolderTree, Loader2, RotateCcw, Undo2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { useModeText } from '../../hooks/useModeText';
import { TauriService } from '../../services/tauri';
import { useJobs } from '../../services/jobs';
import { StudioHomePlan, StudioHomeService, planGroups } from '../../services/studioHome';
import { formatBytes } from '../../utils/bytes';
import { BACK_JOB_KINDS, BACK_PROBLEMS, BackKind, BackPlan, StudioBackService } from '../../services/studioBack';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoveProgress } from './StudioHomeProgress';
import { BackProblem, BackShell } from './BackShell';
import { MoreDetails } from '../common/MoreDetails';

const quiet = 'pz-quiet opacity-80';

const BackPlanView: React.FC<{ plan: BackPlan }> = ({ plan }) => {
  const { tm, t } = useModeText();
  const groups = planGroups({ items: plan.items } as StudioHomePlan);
  const paths = [`${plan.from_home}  →  ${plan.to}`, ...plan.items.map((i) => `${t(`studioHome.group_${i.group}`, { defaultValue: i.group })}: ${i.from.join(', ')}  →  ${i.to}`)].join('\n');
  return (
    <section className="flex flex-col gap-1">
      <p className="font-semibold">{tm('studioBack.size', { size: formatBytes(plan.bytes), count: plan.files })}</p>
      <p>{tm(plan.copy_bytes > 0 ? 'studioBack.otherDrive' : 'studioBack.sameDrive', { size: formatBytes(plan.copy_bytes) })}</p>
      {plan.free_bytes != null && <p className={quiet}>{tm('studioBack.room', { free: formatBytes(plan.free_bytes), drive: plan.drive })}</p>}
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
        {groups.map((g) => (
          <li key={g.group} className={quiet}>
            {t(`studioHome.group_${g.group}`, { defaultValue: g.group })} · {formatBytes(g.bytes)}
            {g.later ? ` · ${tm('studioBack.later')}` : ''}
          </li>
        ))}
      </ul>
      <MoreDetails label={tm('studioBack.pathsTitle')}>{paths}</MoreDetails>
      {plan.left_behind.length > 0 && (
        <div className="mt-1">
          <p className="font-semibold">{tm('studioBack.leftTitle', { count: plan.left_behind.length })}</p>
          <p className={quiet}>{tm('studioBack.leftBody')}</p>
          <MoreDetails label={tm('studioBack.pathsTitle')}>{plan.left_behind.map((l) => `${l.path}  (${l.zomboid ?? '?'}, ${formatBytes(l.bytes)}, ${tm(`studioBack.why_${l.why}`)})`).join('\n')}</MoreDetails>
        </div>
      )}
      {plan.stays.length > 0 && (
        <div className="mt-1">
          <p className="font-semibold">{tm('studioBack.staysTitle')}</p>
          <p className={quiet}>{tm('studioBack.staysBody')}</p>
          <MoreDetails label={tm('studioBack.pathsTitle')}>{plan.stays.map((s) => s.path).join('\n')}</MoreDetails>
        </div>
      )}
    </section>
  );
};

export const BackDialog: React.FC<{ paths: StudioPathsUI; kind: BackKind; onClose: () => void }> = ({ paths, kind, onClose }) => {
  const { tm } = useModeText();
  const [chosen, setChosen] = useState('');
  const [plan, setPlan] = useState<BackPlan | null>(null);
  const [phase, setPhase] = useState<'plan' | 'moving' | 'done'>('plan');
  const [error, setError] = useState<string | null>(null);
  const since = useRef(0);
  const jobs = useJobs();

  useEffect(() => {
    if (kind === 'folder' && !chosen) return;
    let live = true;
    setPlan(null);
    setError(null);
    const timer = window.setTimeout(() => {
      void StudioBackService.plan(paths, kind, chosen).then(
        (p) => live && setPlan(p),
        (e) => live && setError(String(e)),
      );
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [chosen, kind, paths]);

  const pick = async () => {
    const folder = await TauriService.pickFolder(chosen || undefined);
    if (folder) setChosen(folder);
  };

  const go = async () => {
    setError(null);
    since.current = Math.floor(Date.now() / 1000) - 2;
    setPhase('moving');
    try {
      await StudioBackService.run(paths, kind, chosen);
      setPhase('done');
    } catch (e) {
      setError(String(e));
      setPhase('plan');
    }
  };

  const job = jobs.find((j) => BACK_JOB_KINDS.includes(j.kind) && j.started >= since.current) ?? null;
  const canGo = phase === 'plan' && !!plan && !plan.problem && (kind === 'standard' || !!chosen);

  return (
    <BackShell title={tm(`studioBack.title_${kind}`)} lead={tm(`studioBack.lead_${kind}`)} icon={<FolderTree className="w-4 h-4 text-emerald-400" aria-hidden="true" />} onClose={onClose}>
      {phase === 'done' ? (
        <>
          <p className="flex items-center gap-2 font-semibold text-[12px]">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" /> {tm('studioBack.done')}
          </p>
          <div className="flex justify-end">
            <Button kind="primary" size="sm" onClick={() => void StudioHomeService.restart()}>
              <RotateCcw className="w-3 h-3" aria-hidden="true" /> {tm('studioBack.restart')}
            </Button>
          </div>
        </>
      ) : phase === 'moving' ? (
        <>
          <p className="font-semibold">{tm('studioBack.running')}</p>
          <MoveProgress job={job} />
        </>
      ) : (
        <>
          <p className="font-semibold">{tm('studioBack.closeFirst')}</p>
          {kind === 'folder' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button kind="quiet" size="sm" onClick={() => void pick()}>
                <FolderOpen className="w-3 h-3" aria-hidden="true" /> {tm('studioBack.pick')}
              </Button>
              {chosen && <span className="font-mono truncate opacity-80">{chosen}</span>}
            </div>
          )}
          {(kind === 'standard' || chosen) && !plan && !error && (
            <p className="flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {tm('studioBack.measuring')}
            </p>
          )}
          {plan && <BackPlanView plan={plan} />}
          <BackProblem text={error ?? plan?.problem} prefix="studioBack.problem" known={BACK_PROBLEMS} />
          <div className="flex justify-end gap-2">
            <Button kind="quiet" size="sm" onClick={onClose}>
              {tm('studioHome.cancel')}
            </Button>
            <Button kind="primary" size="sm" disabled={!canGo} onClick={() => void go()}>
              {kind === 'folder' ? <FolderTree className="w-3 h-3" aria-hidden="true" /> : <Undo2 className="w-3 h-3" aria-hidden="true" />} {tm(`studioBack.go_${kind}`)}
            </Button>
          </div>
        </>
      )}
    </BackShell>
  );
};
