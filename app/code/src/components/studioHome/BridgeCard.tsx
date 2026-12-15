import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Undo2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { useModeText } from '../../hooks/useModeText';
import { useJobs } from '../../services/jobs';
import { BridgeStatus, ZomboidBridgeService, bridgeState, openBridge } from '../../services/zomboidBridge';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { MoreDetails } from '../common/MoreDetails';
import { BridgeExplain } from './BridgeExplain';
import { BridgeProblem } from './BridgeDialog';
import { BridgeBackDialog } from './BridgeBackDialog';

export const BridgeCard: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { tm, dev } = useModeText();
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [back, setBack] = useState(false);

  const read = useCallback(() => {
    if (paths.is_valid) void ZomboidBridgeService.status(paths).then(setStatus, () => undefined);
  }, [paths]);
  useEffect(read, [read]);

  const job = useJobs().find((j) => j.kind === 'zomboid_bridge');
  const ended = job && job.state !== 'running' ? job.id + job.state : '';
  useEffect(() => {
    if (ended) read();
  }, [ended, read]);

  const run = async (what: 'finish' | 'undo') => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const j = await ZomboidBridgeService[what](paths);
      setNote(j.phase === 'undone' ? tm('bridge.undone') : tm('bridge.done'));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      read();
    }
  };

  const state = bridgeState(status);
  const from = status?.zomboid ?? '';
  const to = status?.target ?? status?.journal?.to ?? '';

  return (
    <section data-help="settings.app.bridge" className="flex flex-col gap-2 border-t border-slate-800 pt-3">
      <h3 className="text-xs font-bold flex items-center gap-1.5">
        <Link2 className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" /> {tm('bridge.cardTitle')}
      </h3>
      {state && <p className="text-[11px] text-slate-300">{tm(`bridge.state.${state}`)}</p>}
      {state && state !== 'none' && (
        <MoreDetails label={tm('bridge.pathsTitle')}>{dev ? tm('bridge.junction', { from, to }) : `${from}  →  ${to}`}</MoreDetails>
      )}
      {note && <p role="status" className="text-[11px] text-emerald-300">{note}</p>}
      <BridgeProblem text={error} />
      <div className="flex flex-wrap gap-2">
        {state === 'none' && (
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => openBridge(status?.studio_home)}>
            <Link2 className="w-3 h-3" aria-hidden="true" /> {tm('bridge.open')}
          </Button>
        )}
        {state === 'unfinished' && (
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => void run('finish')}>
            {tm('bridge.finish')}
          </Button>
        )}
        {state === 'unfinished' && (
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => void run('undo')}>
            <Undo2 className="w-3 h-3" aria-hidden="true" /> {tm('bridge.undo')}
          </Button>
        )}
        {(state === 'ours' || state === 'foreign') && (
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => setBack(true)}>
            <Undo2 className="w-3 h-3" aria-hidden="true" /> {tm('bridge.bringBack')}
          </Button>
        )}
      </div>
      {back && (
        <BridgeBackDialog
          paths={paths}
          onClose={() => {
            setBack(false);
            read();
          }}
        />
      )}
      <BridgeExplain from={state !== 'none' ? from : null} to={state !== 'none' ? to : null} open={false} />
    </section>
  );
};
