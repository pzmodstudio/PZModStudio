import React, { useState } from 'react';
import { useModeText } from '../../hooks/useModeText';
import { AlertTriangle, ArrowUp, CheckCircle2, Clock, Copy, Download, ExternalLink, EyeOff, Info, Loader2, PackageOpen, Trash2 } from 'lucide-react';
import { MenuItem, menuSubjectProps } from '../common/ContextMenu';
import { TauriService } from '../../services/tauri';
import { useDownloads } from '../../services/downloads';
import type { DownloadRow, StudioPathsUI } from '../../types';
import { PageHeader } from '../../theme/ui';
import { TONE } from '../../theme/ui-browse';
import { JobRows } from './JobRows';
import { canMoveUp, downloadCounts, downloadTime, failReason, originLabel, removableIds, rowPercent } from '../../utils/downloads';
import { formatBytes } from '../../utils/bytes';
import { ask } from '../common/ask';

interface DownloadsModuleProps {
  paths: StudioPathsUI;
  /** Items the player took out: the app stops waiting for them. */
  onRemoved?: (workshopIds: string[]) => void;
}

const stateTone: Record<DownloadRow['state'], string> = {
  waiting: 'border-slate-600/60 text-slate-300',
  downloading: 'border-sky-600/60 text-sky-200',
  installing: 'border-sky-600/60 text-sky-200',
  installed: 'border-emerald-600/60 text-emerald-300',
  failed: 'border-red-600/60 text-red-300',
};
const stateIcon = { waiting: Clock, downloading: Download, installing: PackageOpen, installed: CheckCircle2, failed: AlertTriangle };

/**
 * Every Workshop item Steam is fetching for the game, one row each: its name, size, where it
 * came from, its state and, for the one downloading, how far it is. What a program may ask of
 * Steam is offered (download this next, take it out); what Steam does not allow (pausing) is said.
 */
export const DownloadsModule: React.FC<DownloadsModuleProps> = ({ paths, onRemoved }) => {
  const { t, tm } = useModeText();
  const { view, info, refresh } = useDownloads();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const rows = view?.rows ?? [];
  const counts = downloadCounts(rows);
  const removable = removableIds(rows);
  const name = (id: string) => info.get(id)?.title ?? id;

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setNotice(null);
    try {
      const text = await work();
      if (text) setNotice({ tone: 'ok', text });
    } catch (err) {
      setNotice({ tone: 'error', text: String(err) });
    } finally {
      setBusy(null);
      refresh();
    }
  };

  /** Unsubscribes (Steam stops and drops what arrived) and takes the rows off the page. */
  const remove = (ids: string[], label: string) =>
    run(ids.length === 1 ? `remove:${ids[0]}` : 'removeAll', async () => {
      if (!(await ask({ body: ids.length === 1 ? t('downloads.removeConfirm', { name: label }) : t('downloads.removeAllConfirm', { count: ids.length }), danger: true }))) return null;
      const outcome = await TauriService.workshopSubscribe(paths, ids, false);
      if (outcome.done.length > 0) onRemoved?.(outcome.done);
      await TauriService.downloadsHide(paths, outcome.done).catch(() => undefined);
      if (outcome.failed.length > 0) throw new Error(t('downloads.removeFailed', { count: outcome.failed.length, reason: outcome.failed[0][1] }));
      return t('downloads.removed', { count: outcome.done.length });
    });

  const next = (row: DownloadRow) =>
    run(`next:${row.id}`, async () => {
      const taken = await TauriService.downloadsNext(paths, [row.id]);
      return taken.length > 0 ? t('downloads.nextDone', { name: name(row.id) }) : t('downloads.nextNotTaken', { name: name(row.id) });
    });

  const hide = (ids: string[] | null) =>
    run(ids ? `hide:${ids[0]}` : 'clear', async () => {
      await TauriService.downloadsHide(paths, ids);
      return null;
    });

  const button = 'pz-btn pz-pill-s flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-50';

  return (
    <div className="pz-renew flex-1 flex flex-col min-h-0 overflow-y-auto p-6 space-y-4">
      <PageHeader className="pz-workhead" icon={<Download className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />} title={t('downloads.title')}>
        <span className="pz-quiet flex-1 min-w-[260px] text-[11px] text-slate-400 leading-relaxed">{t('downloads.blurb')}</span>
        {removable.length > 1 && (
          <button type="button" disabled={busy !== null} onClick={() => void remove(removable, '')} className={`${button} border-red-800/60 text-red-200 hover:bg-red-950/50`} title={t('downloads.removeAllTitle')}>
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {tm('downloads.removeAll', { count: removable.length })}
          </button>
        )}
        {counts.installed + counts.failed > 0 && (
          <button type="button" disabled={busy !== null} onClick={() => void hide(null)} className={button} title={t('downloads.clearTitle')}>
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> {t('downloads.clear')}
          </button>
        )}
      </PageHeader>

      {view && <div className="pz-metrics shrink-0" role="group" aria-label={t('downloads.counts', counts)}>
        {(['downloading', 'waiting', 'installed', 'failed'] as const).map(state => {
          const Icon = stateIcon[state];
          const amount = state === 'downloading' ? counts.active : counts[state];
          return <div key={state} className={`pz-card pz-card-s pz-metric flex items-center gap-2 border px-3 py-2 text-xs font-semibold ${amount ? stateTone[state] : 'border-line-soft text-ink-3'}`}>
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('downloads.state.' + state)}{state === 'downloading' && ' / ' + t('downloads.state.installing')}</span>
            <strong className="ml-auto text-lg">{amount}</strong>
          </div>;
        })}
      </div>}

      <JobRows />

      {view && !view.steam_running && (
        <div className={`pz-card pz-card-s ${TONE.amber} rounded-md border border-amber-700/60 bg-amber-950/40 px-3 py-2 text-xs text-amber-200 flex items-center gap-2`}>
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" /> {t('downloads.steamClosed')}
        </div>
      )}

      {/* What Steam does not let a program do, said once, with no button. */}
      <div className="pz-quiet pz-note pz-surface-paper rounded-md border border-slate-800 bg-slate-900/40 px-3 py-2 text-[11px] text-slate-400 flex gap-2 leading-relaxed">
        <Info className="w-4 h-4 shrink-0 text-sky-400 mt-0.5" aria-hidden="true" />
        <div className="pz-grid flex-1">
          <div className="pz-half">{t('downloads.howPause')}</div>
          <div className="pz-half">{t('downloads.howOrder')}</div>
        </div>
      </div>

      {notice && (
        <div className={`pz-card pz-card-s ${notice.tone === 'ok' ? TONE.green : TONE.red} rounded-md border px-3 py-2 text-xs ${notice.tone === 'ok' ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200' : 'border-red-700/60 bg-red-950/40 text-red-200'}`}>{notice.text}</div>
      )}

      {!view && (
        <div className="pz-quiet p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {t('downloads.reading')}
        </div>
      )}
      {view && rows.length === 0 && <div className="pz-empty pz-quiet p-8 text-center text-slate-500 text-xs">{t('downloads.empty')}</div>}

      <ul data-help="downloads.rows" className="space-y-2">
        {rows.map((row) => {
          const item = info.get(row.id);
          const pct = rowPercent(row);
          const Icon = stateIcon[row.state];
          const working = busy !== null && busy.endsWith(row.id);
          return (
            <li key={row.id}
              {...menuSubjectProps('row', item?.title ?? row.id, (): MenuItem[] => [
                // The row's own buttons, then its page and its id.
                ...(canMoveUp(rows, row) ? [{ label: t('downloads.next'), title: t('downloads.nextTitle'), icon: ArrowUp, disabled: busy !== null, onSelect: () => void next(row) }] : []),
                ...(row.can_remove && (row.state === 'waiting' || row.state === 'downloading' || row.state === 'failed')
                  ? [{ label: tm('downloads.remove'), title: t('downloads.removeTitle'), icon: Trash2, danger: true, disabled: busy !== null, onSelect: () => void remove([row.id], name(row.id)) }] : []),
                ...(row.state === 'failed' && !row.can_remove ? [{ label: t('downloads.hide'), title: t('downloads.hideTitle'), icon: EyeOff, disabled: busy !== null, onSelect: () => void hide([row.id]) }] : []),
                { label: t('browse.workshop.openPage'), icon: ExternalLink, separatorBefore: true, onSelect: () => void TauriService.openExternalUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${row.id}`) },
                { label: t('browse.workshop.copyId'), icon: Copy, onSelect: () => void navigator.clipboard?.writeText(row.id).catch(() => undefined) },
              ])}
              className={`pz-list-row pz-card-flat pz-card-flat-s border border-slate-800 bg-slate-900/60 px-3 py-2 flex flex-wrap items-center gap-3 ${row.state === 'installed' ? 'opacity-70' : ''}`}>
              {item?.preview ? (
                <img src={item.preview} alt="" className="w-10 h-10 rounded object-cover shrink-0 bg-slate-800" loading="lazy" />
              ) : (
                <div className="w-10 h-10 rounded bg-slate-800 shrink-0" />
              )}
              <div className="flex-[1_1_14rem] min-w-0 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-sm text-slate-100 truncate" title={row.id}>{item?.title ?? row.id}</span>
                  {item?.size ? <span className="text-[10px] font-mono text-slate-500 shrink-0">{formatBytes(item.size)}</span> : null}
                  {row.update && <span className="pz-quiet text-[10px] px-1.5 rounded border border-slate-700 text-slate-400 shrink-0">{t('downloads.update')}</span>}
                </div>
                <div className="pz-quiet text-[11px] text-slate-400 flex flex-wrap gap-x-3">
                  <time className="tabular-nums">{downloadTime(row)}</time>
                  <span>{t('downloads.from', { origin: originLabel(row.origin, t) })}</span>
                </div>
                {!!row.required_by?.length && (
                  <div className="text-[11px] text-ink-2 break-words">{t('browse.requirements.neededBy', { names: row.required_by.join(', ') })}</div>
                )}
                {(row.state === 'downloading' || row.state === 'installing') && (
                  <div className="space-y-0.5">
                    <div role="progressbar" aria-label={item?.title ?? row.id} aria-valuenow={pct ?? undefined} className="h-1.5 rounded bg-slate-800 overflow-hidden">
                      {pct != null ? <div className="h-full bg-sky-500 transition-[width] duration-700" style={{ width: `${pct}%` }} /> : <div className="h-full w-1/3 bg-sky-500/70 animate-pulse" />}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {row.state === 'downloading' && row.total_bytes ? `${formatBytes(row.done_bytes ?? 0)} / ${formatBytes(row.total_bytes)}` : ''}
                      {row.job_others > 0 ? ` ${t('downloads.jobShared', { count: row.job_others })}` : ''}
                    </div>
                  </div>
                )}
                {row.state === 'failed' && <div className="text-[11px] text-red-300">{failReason(row.why, t)}</div>}
                {row.state === 'waiting' && row.asked_next && <div className="text-[11px] text-sky-300">{t('downloads.askedNext')}</div>}
              </div>
              <span className={`pz-chip pz-stamp-s inline-flex items-center gap-1 px-2 py-0.5 border text-[10.5px] font-semibold shrink-0 ${stateTone[row.state]}`}>
                <Icon className="w-3 h-3" aria-hidden="true" />
                {t(`downloads.state.${row.state}`)}
                {row.state === 'downloading' && pct != null ? ` ${pct}%` : ''}
              </span>
              <div className="pz-actions ml-auto empty:hidden">
                {working && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" aria-hidden="true" />}
                {canMoveUp(rows, row) && (
                  <button type="button" disabled={busy !== null} onClick={() => void next(row)} className={button} title={t('downloads.nextTitle')}>
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" /> {t('downloads.next')}
                  </button>
                )}
                {row.can_remove && (row.state === 'waiting' || row.state === 'downloading' || row.state === 'failed') && (
                  <button type="button" disabled={busy !== null} onClick={() => void remove([row.id], name(row.id))} className={`${button} hover:border-red-700/60`} title={t('downloads.removeTitle')}>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {tm('downloads.remove')}
                  </button>
                )}
                {row.state === 'failed' && !row.can_remove && (
                  <button type="button" disabled={busy !== null} onClick={() => void hide([row.id])} className={button} title={t('downloads.hideTitle')}>
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> {t('downloads.hide')}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
