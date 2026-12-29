import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderTree, RotateCcw, Undo2, X } from 'lucide-react';
import { STUDIO_HOME_OPEN_EVENT, StudioHomeService, StudioHomeStatus, offerFor } from '../../services/studioHome';
import { StudioHomeDialog, StudioHomeMode } from './StudioHomeDialog';
import { StudioHomeAdopt } from './StudioHomeAdopt';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { useJobs } from '../../services/jobs';
import { BRIDGE_AFTER_MOVE, BRIDGE_OPEN_EVENT } from '../../services/zomboidBridge';
import { BridgeDialog } from './BridgeDialog';
import { protectionWords } from '../builds/protection';

/**
 * The Studio folder's one line at the top of the window, when there is something to say: a first
 * start (the dialog opens by itself), the one-time offer to a player who already uses the Studio
 * (keep everything where it is, the default, or move it), a move cut short (finish or undo) or the
 * start again after a move. Answered once; then only Settings asks. Also opens the dialog when
 * Settings asks for it.
 */
export const StudioHomeOffer: React.FC<{ paths: StudioPathsUI; quiet?: boolean }> = ({ paths, quiet = false }) => {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<StudioHomeStatus | null>(null);
  const [dialog, setDialog] = useState<{ mode: StudioHomeMode; initial?: string | null } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bridgeBase, setBridgeBase] = useState<string | null | undefined>(undefined);
  const [wantWelcome, setWantWelcome] = useState(false);
  const welcomeClosed = useRef(false);

  const read = useCallback(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir) return;
    void StudioHomeService.status(paths).then(
      (s) => {
        setStatus(s);
        setWantWelcome(offerFor(s) === 'welcome');
      },
      () => undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.is_valid, paths.user_zomboid_dir]);

  useEffect(read, [read]);

  useEffect(() => {
    if (wantWelcome && !quiet && !welcomeClosed.current) setDialog((d) => d ?? { mode: 'welcome' });
  }, [wantWelcome, quiet]);

  const moveJob = useJobs().find((j) => j.kind === 'studio_home');
  const moveEnded = moveJob && moveJob.state !== 'running' ? moveJob.id + moveJob.state : '';
  useEffect(() => {
    if (moveEnded) read();
  }, [moveEnded, read]);

  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: StudioHomeMode; initial?: string | null }>).detail ?? {};
      setDialog({ mode: detail.mode ?? 'move', initial: detail.initial ?? null });
    };
    window.addEventListener(STUDIO_HOME_OPEN_EVENT, open);
    return () => window.removeEventListener(STUDIO_HOME_OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    const open = (e: Event) => setBridgeBase((e as CustomEvent<{ base?: string | null }>).detail?.base ?? null);
    window.addEventListener(BRIDGE_OPEN_EVENT, open);
    return () => window.removeEventListener(BRIDGE_OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    if (status?.mode !== 'home' || status.restart_needed || !localStorage.getItem(BRIDGE_AFTER_MOVE)) return;
    localStorage.removeItem(BRIDGE_AFTER_MOVE);
    setBridgeBase(status.home);
  }, [status]);

  const offer = offerFor(status);

  const keep = async () => {
    setBusy(true);
    try {
      await StudioHomeService.decline();
    } catch {
      // Asked again next start.
    } finally {
      setBusy(false);
      read();
    }
  };
  const undo = async () => {
    setBusy(true);
    try {
      await StudioHomeService.cancel();
    } catch {
      // Shown again with the next reading.
    } finally {
      setBusy(false);
      read();
    }
  };

  if (status?.recovery) return <div role="alert" className="p-2 text-warn-300 text-xs">{protectionWords(i18n.language).recovery(status.recovery)}</div>;
  const banner = !hidden && offer && offer !== 'welcome' && (
    <div role="status" className="flex flex-wrap items-center gap-3 px-4 py-2 bg-emerald-950/50 border-b border-emerald-800/60 text-xs text-emerald-50">
      <FolderTree className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-[260px]">
        <span className="font-semibold">{t(`studioHome.offer_${offer}_title`)}</span>{' '}
        <span className="text-emerald-100/80">{t(`studioHome.offer_${offer}_body`, { folder: status?.moving_to ?? status?.home ?? '' })}</span>
      </div>
      {offer === 'offer' && (
        <>
          <button data-tone="go" type="button" disabled={busy} onClick={() => void keep()} className="pz-btn pz-btn-primary pz-go-s px-3 py-1 rounded-md font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer disabled:opacity-60">
            {t('studioHome.keep')}
          </button>
          <button type="button" disabled={busy} onClick={() => setDialog({ mode: 'move' })} className="px-3 py-1 rounded-md font-bold border border-emerald-700 text-emerald-100 hover:bg-emerald-900/60 cursor-pointer disabled:opacity-60">
            {t('studioHome.moveOffer')}
          </button>
        </>
      )}
      {offer === 'resume' && (
        <>
          <button data-tone="go" type="button" disabled={busy} onClick={() => setDialog({ mode: 'move', initial: status?.moving_to })} className="pz-btn pz-btn-primary pz-go-s px-3 py-1 rounded-md font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer disabled:opacity-60">
            {t('studioHome.finish')}
          </button>
          <button type="button" disabled={busy} onClick={() => void undo()} className="flex items-center gap-1 px-3 py-1 rounded-md font-bold border border-emerald-700 text-emerald-100 hover:bg-emerald-900/60 cursor-pointer disabled:opacity-60">
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('studioHome.undo')}
          </button>
        </>
      )}
      {offer === 'restart' && (
        <button data-tone="go" type="button" onClick={() => void StudioHomeService.restart()} className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1 px-3 py-1 rounded-md font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer">
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('studioHome.restart')}
        </button>
      )}
      {offer !== 'restart' && (
        <button type="button" onClick={() => setHidden(true)} title={t('studioHome.later_hide')} className="p-1 rounded-md text-emerald-200 hover:bg-emerald-900/60 cursor-pointer" aria-label={t('studioHome.later_hide')}>
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  return (
    <>
      <StudioHomeAdopt paths={paths} />
      {bridgeBase !== undefined && <BridgeDialog paths={paths} base={bridgeBase} onClose={() => setBridgeBase(undefined)} />}
      {banner}
      {dialog && (
        <StudioHomeDialog
          paths={paths}
          mode={dialog.mode}
          initial={dialog.initial}
          onClose={() => {
            if (dialog.mode === 'welcome') welcomeClosed.current = true;
            setDialog(null);
            read();
          }}
          onDeclined={read}
        />
      )}
    </>
  );
};
