import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWin, HalfZone, Rect, zoneRect } from '../../utils/windows';
import { WinCard } from './WinCard';

/** After a snap to one half: the other windows, to fill the other half with one click. */
export const SnapAssist: React.FC<{ zone: HalfZone; area: Rect; z: number; wins: AppWin[]; onPick: (id: string) => void; onDone: () => void }> = ({ zone, area, z, wins, onPick, onDone }) => {
  const { t } = useTranslation();
  const r = zoneRect(zone, area);
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onDone();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onDone]);
  return (
    <div
      data-window-keep
      role="dialog"
      aria-modal="false"
      aria-label={t('windows.assistTitle')}
      className="pz-win-assist fixed flex flex-col gap-3 p-4 rounded-xl overflow-auto"
      style={{ left: r.x + 6, top: r.y + 6, width: r.w - 12, height: r.h - 12, zIndex: z }}
      onPointerDown={(e) => e.target === e.currentTarget && onDone()}
    >
      <p className="text-xs font-bold text-slate-200">{t('windows.assistTitle')}</p>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
        {wins.map((w, n) => (
          <button key={w.id} ref={n === 0 ? first : undefined} type="button" onClick={() => onPick(w.id)} className="pz-win-card text-left rounded-lg cursor-pointer">
            <WinCard win={w} />
          </button>
        ))}
      </div>
      <button type="button" onClick={onDone} className="self-start text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer">
        {t('windows.assistSkip')}
      </button>
    </div>
  );
};
