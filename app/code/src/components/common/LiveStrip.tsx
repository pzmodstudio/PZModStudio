import React from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, ChevronRight } from 'lucide-react';
import { ModInfo } from '../../types';
import { useGameLive } from '../../hooks/useGameLive';
import { TONE_TEXT, fpsSeries, fpsTone, gb, heapTone, sparkPoints, summarizeLive, worstTone } from '../../utils/liveStrip';

const SPARK_W = 56;
const SPARK_H = 14;

const Sep = () => <span className="text-slate-700" aria-hidden="true">·</span>;

/**
 * One slim line under the top bar while the game runs, on every screen: how it runs now. A click
 * opens the Monitor's Live panel. Nothing shows while the game is closed.
 */
export const LiveStrip: React.FC<{ mods: ModInfo[]; onOpen: () => void }> = ({ mods, onOpen }) => {
  const { t } = useTranslation();
  const { snap } = useGameLive();
  const sum = summarizeLive(snap);
  if (!snap || !sum) return null;

  const spark = sparkPoints(fpsSeries(snap.history), SPARK_W, SPARK_H);
  const topName = sum.top ? mods.find((m) => m.mod_id === sum.top!.modId)?.name ?? sum.top.name : '';
  const errTone = sum.errors != null && sum.errors > 0 ? 'text-red-300 font-bold' : 'text-emerald-300';

  return (
    <button
      type="button"
      onClick={onOpen}
      data-help="shell.live"
      title={t('liveStrip.title')}
      className="pz-live h-7 shrink-0 w-full flex items-center gap-2.5 px-4 bg-slate-900/80 border-b border-emerald-900/50 hover:bg-slate-800/70 cursor-pointer text-[11px] font-mono text-slate-300 overflow-hidden whitespace-nowrap text-left"
    >
      <span className="flex items-center gap-1.5 font-sans font-bold text-emerald-300" title={sum.inGame ? t('liveStrip.playingTip') : t('liveStrip.openTip')}>
        <span className="relative flex w-2 h-2">
          <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-60 animate-ping" />
          <span className="relative w-2 h-2 rounded-full bg-emerald-400" />
        </span>
        <Activity className="w-3.5 h-3.5" aria-hidden="true" />
        {sum.inGame ? t('liveStrip.playing') : t('liveStrip.open')}
      </span>

      {sum.fps != null && (
        <>
          <Sep />
          <span className="flex items-center gap-1.5" title={t('liveStrip.fpsTip')}>
            {spark && (
              <svg width={SPARK_W} height={SPARK_H} className="text-sky-400" aria-hidden="true">
                <polyline points={spark} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
              </svg>
            )}
            <span className={`font-bold ${TONE_TEXT[fpsTone(sum.fps)]}`}>{t('liveStrip.fps', { fps: Math.round(sum.fps) })}</span>
          </span>
          {sum.worstMs != null && (
            <span className={TONE_TEXT[worstTone(sum.worstMs)]} title={t('liveStrip.worstTip')}>
              {t('liveStrip.worst', { ms: Math.round(sum.worstMs) })}
            </span>
          )}
        </>
      )}

      {sum.heap && sum.heap.max ? (
        <>
          <Sep />
          <span className={TONE_TEXT[heapTone(sum.heap.used, sum.heap.max)]} title={t('liveStrip.heapTip')}>
            {t('liveStrip.heap', { used: gb(sum.heap.used), max: gb(sum.heap.max) })}
          </span>
        </>
      ) : sum.ramMb != null ? (
        <>
          <Sep />
          <span title={t('liveStrip.ramTip', { free: gb(snap.pc_free_mb), total: gb(snap.pc_total_mb) })}>{t('liveStrip.ram', { gb: gb(sum.ramMb) })}</span>
        </>
      ) : null}

      {sum.cpu != null && (
        <>
          <Sep />
          <span title={t('liveStrip.cpuTip')}>{t('liveStrip.cpu', { pct: Math.round(sum.cpu) })}</span>
        </>
      )}

      {sum.errors != null && (
        <>
          <Sep />
          <span className={errTone} title={t('liveStrip.errorsTip')}>
            {sum.errors > 0 ? t('liveStrip.errors', { count: sum.errors }) : t('liveStrip.errorsNone')}
          </span>
        </>
      )}

      {sum.top && (
        <>
          <Sep />
          <span className="min-w-0 truncate" title={t('liveStrip.topTip')}>
            {t('liveStrip.top', { name: topName, ms: sum.top.msPerS.toFixed(1) })}
          </span>
        </>
      )}

      <span className="ml-auto flex items-center gap-0.5 font-sans text-slate-500 shrink-0">
        {t('liveStrip.more')}
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};
