import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Loader2, Trash2, Users, Wand2 } from 'lucide-react';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, explainError } from '../../services/tauri';
import { formatBytes } from '../browse/common';
import { MpSecondCheck, MpSecondPlan } from '../../types';
import { CopyExplainer } from '../copies/CopyExplainer';
import { ask } from '../common/ask';

interface Props {
  paths: StudioPathsUI;
  plan: MpSecondPlan | null;
  check: MpSecondCheck | null;
  running: boolean;
  preparing: boolean;
  onPrepare: () => void;
  onChanged: () => void;
}

const size = (n: number) => formatBytes(n) || '0 B';

/**
 * Player 2's own Zomboid folder, said before it is made: where, what goes in, what it takes
 * (measured from the mods to copy) against the free space, and how to take it away again.
 */
export const Player2Card: React.FC<Props> = ({ paths, plan, check, running, preparing, onPrepare, onChanged }) => {
  const { t } = useTranslation();
  const [removing, setRemoving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!plan) return null;
  const free = plan.free_bytes;
  const tooBig = free !== null && plan.copy_bytes > free;
  const needsWork = !plan.exists || !check?.ready;
  const remove = async () => {
    if (!(await ask({ body: t('cleanup.secondConfirm', { dir: plan.second_dir, size: size(plan.bytes) }), danger: true }))) return;
    setRemoving(true);
    setNote(null);
    try {
      await TauriService.cleanupRemoveSecond(paths);
      setNote({ ok: true, text: t('cleanup.secondDone', { dir: plan.second_dir }) });
    } catch (err) {
      setNote({ ok: false, text: explainError(err) });
    } finally {
      setRemoving(false);
      onChanged();
    }
  };
  const line = (label: string, text: React.ReactNode) => (
    <div className="flex gap-2">
      <span className="w-28 shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 break-words">{text}</span>
    </div>
  );
  return (
    <div className="pz-body pz-panel pz-surface-glass p-3 flex flex-col gap-2 text-[11px] text-slate-300">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
        <Users className="w-4 h-4 text-purple-300" aria-hidden="true" /> {t('servers.mpTest.p2.title')}
        <span className="pz-quiet text-[10px] font-normal text-slate-500">{t('servers.mpTest.p2.devOnly')}</span>
      </div>
      <div className="text-slate-400">{plan.exists ? t('servers.mpTest.p2.whyExists') : t('servers.mpTest.p2.why')}</div>
      {line(t('servers.mpTest.p2.where'), <span className="font-mono">{plan.second_dir}</span>)}
      {line(t('servers.mpTest.p2.inside'), `${t('servers.mpTest.p2.insideText', { n: plan.to_copy.length + plan.to_link.length + plan.kept.length })}${plan.to_link.length > 0 ? ' ' + t('servers.mpTest.p2.insideLinks', { links: plan.to_link.length }) : ''}`)}
      {plan.exists && line(t('servers.mpTest.p2.now'), size(plan.bytes))}
      {needsWork && line(plan.exists ? t('servers.mpTest.p2.update') : t('servers.mpTest.p2.takes'), t('servers.mpTest.p2.takesText', { size: size(plan.copy_bytes), n: plan.to_copy.length }))}
      {line(t('servers.mpTest.p2.free'), free !== null ? t('servers.mpTest.p2.freeText', { disk: plan.disk, free: size(free) }) : t('servers.mpTest.p2.notMeasured'))}
      {plan.missing.length > 0 && <div className="text-amber-200">{t('servers.mpTest.missing', { mods: plan.missing.join(', ') })}</div>}
      {tooBig && <div className="text-red-300">{t('servers.mpTest.p2.noRoom')}</div>}
      <div className="text-slate-500">{t('servers.mpTest.p2.removeLater')}</div>
      {plan.exists && <CopyExplainer paths={paths} kind="second" />}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {needsWork && (
          <button data-tone="neutral" type="button" onClick={onPrepare} disabled={preparing || running || tooBig || removing} className="pz-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold pz-pill-s bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer disabled:opacity-60">
            {preparing ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {plan.exists ? t('servers.mpTest.p2.updateButton', { size: size(plan.copy_bytes) }) : t('servers.mpTest.p2.create', { size: size(plan.copy_bytes) })}
          </button>
        )}
        {plan.exists && !needsWork && <span className="text-emerald-300">{t('servers.mpTest.secondReady')}</span>}
        {plan.exists && (
          <>
            <button data-tone="neutral" type="button" onClick={() => void TauriService.mpTestOpenSecondDir(paths)} className="flex items-center gap-1 px-2 py-1 rounded text-[11px] pz-btn pz-pill-s bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer">
              <FolderOpen className="w-3 h-3" aria-hidden="true" /> {t('servers.mpTest.openSecondDir')}
            </button>
            <button type="button" onClick={() => void remove()} disabled={running || removing || preparing} title={running ? t('servers.mpTest.p2.removeRunning') : undefined} className="ml-auto flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-red-800/70 text-red-200 hover:bg-red-950/40 cursor-pointer disabled:opacity-50">
              {removing ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <Trash2 className="w-3 h-3" aria-hidden="true" />}
              {t('servers.mpTest.p2.remove', { size: size(plan.bytes) })}
            </button>
          </>
        )}
      </div>
      {note && <div className={note.ok ? 'text-emerald-300' : 'text-red-300'}>{note.text}</div>}
    </div>
  );
};
