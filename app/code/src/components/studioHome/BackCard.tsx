import React, { useCallback, useEffect, useState } from 'react';
import { FolderInput, RotateCcw, Undo2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { useModeText } from '../../hooks/useModeText';
import { useJobs } from '../../services/jobs';
import { BACK_JOB_KINDS, BACK_PROBLEMS, BackKind, BackStatus, StudioBackService, backState } from '../../services/studioBack';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoreDetails } from '../common/MoreDetails';
import { BackDialog } from './BackDialog';
import { BackProblem } from './BackShell';

export const BackCard: React.FC<{ paths: StudioPathsUI; oneFolder: boolean; onChanged: () => void }> = ({ paths, oneFolder, onChanged }) => {
  const { tm } = useModeText();
  const [status, setStatus] = useState<BackStatus | null>(null);
  const [open, setOpen] = useState<BackKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(() => void StudioBackService.status().then(setStatus, () => undefined), []);
  useEffect(read, [read]);
  const job = useJobs().find((j) => BACK_JOB_KINDS.includes(j.kind));
  const ended = job && job.state !== 'running' ? job.id + job.state : '';
  useEffect(() => {
    if (ended) read();
  }, [ended, read]);

  const undo = async () => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const r = await StudioBackService.undo(paths);
      setNote(tm(r === 'cancelled' ? 'studioBack.cancelled' : 'studioBack.done'));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      read();
      onChanged();
    }
  };

  const state = backState(status);
  const left = [...(status?.left_behind ?? []), ...(status?.left ?? [])];

  return (
    <div className="flex flex-col gap-2">
      {state && <p className="text-[11px] text-slate-300">{tm(`studioBack.state_${state}`)}</p>}
      {status && status.left_behind.length > 0 && <p className="text-[11px] text-amber-200">{tm('studioBack.leftAfter', { count: status.left_behind.length })}</p>}
      {status && <MoreDetails label={tm('studioBack.pathsTitle')}>{[`${status.from_home}  →  ${status.to}`, ...left].join('\n')}</MoreDetails>}
      {note && <p role="status" className="text-[11px] text-emerald-300">{note}</p>}
      <BackProblem text={error} prefix="studioBack.problem" known={BACK_PROBLEMS} />
      <div className="flex flex-wrap gap-2">
        {oneFolder && state !== 'copying' && (
          <>
            <Button kind="quiet" size="sm" disabled={busy} onClick={() => setOpen('folder')}>
              <FolderInput className="w-3 h-3" aria-hidden="true" /> {tm('studioBack.moveOther')}
            </Button>
            <Button kind="quiet" size="sm" disabled={busy} onClick={() => setOpen('standard')}>
              <Undo2 className="w-3 h-3" aria-hidden="true" /> {tm('studioBack.toStandard')}
            </Button>
          </>
        )}
        {(state === 'copying' || state === 'done_folder' || state === 'done_standard') && (
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => void undo()}>
            <RotateCcw className="w-3 h-3" aria-hidden="true" /> {tm('studioBack.undo')}
          </Button>
        )}
      </div>
      {open && (
        <BackDialog
          paths={paths}
          kind={open}
          onClose={() => {
            setOpen(null);
            read();
            onChanged();
          }}
        />
      )}
    </div>
  );
};
