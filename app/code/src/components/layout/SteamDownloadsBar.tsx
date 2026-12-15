import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDownloads } from '../../services/downloads';
import { noteChange } from '../../services/changes';
import { playUi } from '../../services/uiSound';
import { SteamDownloads } from '../../types';

const DONE_SHOWN_MS = 10000;

const mb = (bytes: number) => (bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 1 : 0);

export function useDownloadDone(state: SteamDownloads | null, announce = true, shownMs = DONE_SHOWN_MS) {
  const [done, setDone] = useState<SteamDownloads['finished']>(null);
  const lastFinished = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!state) return;
    const at = state.finished?.at ?? null;
    if (lastFinished.current !== undefined && at && at !== lastFinished.current && state.finished) {
      setDone(state.finished);
      if (announce) {
        playUi(state.finished.ok ? 'download-done' : 'stinger-lose');
        noteChange('mods');
      }
      window.setTimeout(() => setDone((d) => (d?.at === at ? null : d)), shownMs);
    }
    lastFinished.current = at;
  }, [state, announce, shownMs]);
  return [done, setDone] as const;
}

export { mb as downloadMb };

export type DownloadBatch = { profileId: string; name: string; total: number; left: number };

export const SteamDownloadsBar: React.FC<{ batches?: DownloadBatch[]; onStopWaiting?: (profileId: string) => void }> = ({ batches = [], onStopWaiting }) => {
  const { t } = useTranslation();
  const { view, openPage } = useDownloads();
  const state: SteamDownloads | null = view?.steam ?? null;
  useDownloadDone(state);
  const shown = batches.length > 0;

  const bar = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = bar.current;
    if (!shown || !el) {
      root.style.setProperty('--downloads-bar-h', '0px');
      return;
    }
    const fit = () => root.style.setProperty('--downloads-bar-h', `${el.offsetHeight + 24}px`);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.setProperty('--downloads-bar-h', '0px');
    };
  }, [shown]);

  if (!shown) return null;

  return (
    <div ref={bar} className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] w-[26rem] max-w-[calc(100vw-2rem)]" role="status" aria-live="polite">
      <div className="pz-menu pz-float px-3 py-2 border border-sky-700/50 bg-slate-900/95 shadow-lg text-slate-100">
        <div className="flex items-center gap-2 text-[11px]">
          <Download className="w-4 h-4 shrink-0 text-sky-400" />
          <span className="flex-1 text-slate-300">{t('steamDownloads.batchWaiting')}</span>
          {openPage && (
            <button type="button" onClick={openPage} className="shrink-0 px-1.5 py-0.5 rounded border border-sky-700/60 text-[10px] font-semibold text-sky-200 hover:bg-sky-900/50 cursor-pointer">
              {t('downloads.goTo')}
            </button>
          )}
        </div>
        {batches.map((b) => {
          const arrived = Math.max(0, b.total - b.left);
          const pct = b.total > 0 ? Math.round((arrived / b.total) * 100) : 0;
          return (
            <div key={b.profileId} className="mt-1.5">
              <div className="flex items-center gap-2 text-[10.5px] text-slate-300">
                <span className="flex-1 min-w-0 truncate">{t('steamDownloads.batch', { name: b.name, arrived, total: b.total })}</span>
                <span className="font-mono text-emerald-200 shrink-0">{pct}%</span>
                {onStopWaiting && (
                  <button type="button" onClick={() => onStopWaiting(b.profileId)} className="text-slate-400 hover:text-slate-200 cursor-pointer" title={t('steamDownloads.stopWaiting')} aria-label={t('steamDownloads.stopWaiting')}>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="mt-1 h-1 rounded bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
