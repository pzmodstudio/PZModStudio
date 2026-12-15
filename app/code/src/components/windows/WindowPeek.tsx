import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { AppWin, WinKind } from '../../utils/windows';
import { Box, peekGrid, peekPlacement, peekRoom } from '../../utils/winPeek';
import { KIND_ICON, kindName } from './kinds';
import { WinShot } from './WinShot';

interface Props {
  id: string;
  kind: WinKind;
  wins: AppWin[];
  button: Box;
  /** The bar's edge the panel hangs from (its top for a bottom bar); none for the corner dock. */
  edge?: number;
  side: 'top' | 'bottom';
  frontId: string | undefined;
  onPick: (id: string) => void;
  onClose: (id: string) => void;
  onMenu: (e: React.MouseEvent, w: AppWin) => void;
  onEnter: () => void;
  onLeave: () => void;
  onEscape: () => void;
}

/**
 * The taskbar's preview, like Windows: hanging from the bar at the button, a thumbnail per window
 * with its title and ×, all of them fitting (smaller, in rows, then "+N"): no scroll bar. Drawn on
 * the page itself: a bar with blur or sliding (auto-hide) would otherwise move where it lands.
 */
export const WindowPeek: React.FC<Props> = ({ id, kind, wins, button, edge, side, frontId, onPick, onClose, onMenu, onEnter, onLeave, onEscape }) => {
  const { t } = useTranslation();
  const vp = { w: window.innerWidth, h: window.innerHeight };
  const grid = peekGrid(wins.length, vp.w, peekRoom(button, side, vp, edge));
  const place = peekPlacement(button, side, grid.width, vp, edge);
  const Icon = KIND_ICON[kind];
  // The ones used last first when they do not all fit.
  const shown = grid.more > 0 ? [...wins].sort((a, b) => b.z - a.z).slice(0, grid.shown) : wins;
  return createPortal(
    <div
      id={id}
      data-window-keep
      data-side={side}
      role="group"
      aria-label={kindName(kind)}
      className="pz-menu pz-peek pz-float fixed z-[96] p-1.5 rounded-xl"
      style={{ left: place.left, width: place.width, ...(place.top !== undefined ? { top: place.top } : { bottom: place.bottom }) }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onKeyDown={(e) => e.key === 'Escape' && onEscape()}
    >
      <span className="pz-peek-arrow" style={{ left: place.arrow }} aria-hidden="true" />
      <div role="list" className="relative grid gap-1.5 overflow-hidden" style={{ gridTemplateColumns: `repeat(${grid.cols}, max-content)` }}>
        {shown.map((w) => (
          <div key={w.id} role="listitem" data-front={w.id === frontId || undefined} className="pz-peek-card group shrink-0 rounded-lg p-1" onContextMenu={(e) => onMenu(e, w)}>
            <div className="flex items-center gap-1.5 h-6 pl-1 min-w-0" style={{ width: grid.thumbW }}>
              <Icon className="pz-win-icon w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-0 truncate text-[11px] font-bold text-slate-200" title={w.title}>
                {w.title}
              </span>
              <button data-tone="neutral"
                type="button"
                onClick={() => onClose(w.id)}
                className="pz-btn pz-btn-icon shrink-0 p-1 text-slate-300 hover:bg-rose-600 hover:text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                title={t('windows.close')}
                aria-label={`${t('windows.close')}: ${w.title}`}
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onPick(w.id)}
              className="block mt-1 rounded-md cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={w.state === 'minimised' ? `${w.title} (${t('windows.minimised')})` : w.title}
            >
              <WinShot win={w} width={grid.thumbW} />
            </button>
          </div>
        ))}
        {grid.more > 0 && (
          <div role="listitem" className="pz-peek-more rounded-lg flex flex-col items-center justify-center gap-1 text-center px-2" style={{ width: grid.thumbW + 8 }}>
            <span className="text-lg font-bold text-slate-200">+{grid.more}</span>
            <span className="pz-quiet text-[10px] leading-snug text-slate-400">{t('windows.peekMore', { count: grid.more })}</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
