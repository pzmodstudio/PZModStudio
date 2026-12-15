import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GripHorizontal, HelpCircle, Minus, MoveDiagonal2, PanelRight, PictureInPicture2, X } from 'lucide-react';
import { HelpRect, HelpWindowState, clampHelpRect, defaultHelpRect } from './helpWindowState';
import { SPOT_Z, useSpotTarget } from './HelpSpotlight';
import { HelpMoreMenu } from './HelpMoreMenu';
import type { MenuItem } from './ContextMenu';
import { dodgeHelpRect } from './helpDodge';
import './helpWindow.css';

/** The window less the bar at its edge, so the floating help never goes under it. */
const viewport = () => {
  const css = getComputedStyle(document.documentElement);
  const bar = (parseFloat(css.getPropertyValue('--pz-taskbar-bottom')) || 0) + (parseFloat(css.getPropertyValue('--pz-taskbar-top')) || 0);
  return { w: window.innerWidth, h: window.innerHeight - bar };
};
const STEP = 20;

/** Where the docked column sits: the right edge, under the top bar, above the bottom bar. */
const dockedRect = (): HelpRect => {
  const css = getComputedStyle(document.documentElement);
  const top = 56 + (parseFloat(css.getPropertyValue('--pz-taskbar-top')) || 0);
  const bottom = parseFloat(css.getPropertyValue('--pz-taskbar-bottom')) || 0;
  const w = Math.min(520, window.innerWidth);
  return { x: window.innerWidth - w, y: top, w, h: window.innerHeight - top - bottom };
};

type Props = {
  win: HelpWindowState;
  /** Changes the state; `persist` false while a drag is under way. */
  onWin: (next: HelpWindowState, persist?: boolean) => void;
  onClose: () => void;
  onMinimise: () => void;
  more: MenuItem[];
  top?: React.ReactNode;
  children: React.ReactNode;
  panelRef: React.RefObject<HTMLElement | null>;
  /** Its place among the app's windows, and what brings it to their front. */
  z?: number;
  onFront?: () => void;
};

/** The help column docked on the right, or the same help as a window the player moves and resizes. */
export const HelpFrame: React.FC<Props> = ({ win, onWin, onClose, onMinimise, more, top, children, panelRef, z, onFront }) => {
  const { t } = useTranslation();
  const floating = win.mode === 'floating';
  const rect = win.rect ?? defaultHelpRect(viewport());
  const drag = useRef<{ kind: 'move' | 'size'; px: number; py: number; start: HelpRect } | null>(null);
  const [dragging, setDragging] = useState(false);
  // Out of the way of what it lights: its own place (`rect`, or the docked column) stays the player's.
  const lit = useSpotTarget();
  const home = floating ? rect : dockedRect();
  // (in screen coordinates: everything above the bottom bar)
  const screen = { w: window.innerWidth, h: window.innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pz-taskbar-bottom')) || 0) };
  const dodge = dragging ? { rect: home, how: 'home' as const } : dodgeHelpRect(home, lit, screen);
  const away = dodge.how === 'move' || dodge.how === 'shrink';

  useEffect(() => {
    if (!floating) return;
    const fit = () => onWin({ ...win, rect: clampHelpRect(rect, viewport()) });
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  const setRect = (r: HelpRect, persist = true) => onWin({ ...win, rect: clampHelpRect(r, viewport()) }, persist);

  const begin = (kind: 'move' | 'size') => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if (kind === 'move' && (e.target as Element).closest('button:not([data-move])')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, px: e.clientX, py: e.clientY, start: rect };
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    const s = d.start;
    setRect(d.kind === 'move' ? { ...s, x: s.x + dx, y: s.y + dy } : { ...s, w: s.w + dx, h: s.h + dy }, false);
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    onWin({ ...win, rect }, true);
  };
  const keys = (kind: 'move' | 'size') => (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!d) return;
    e.preventDefault();
    setRect(kind === 'move' ? { ...rect, x: rect.x + d[0], y: rect.y + d[1] } : { ...rect, w: rect.w + d[0], h: rect.h + d[1] });
  };

  const btn = 'pz-btn pz-btn-icon flex items-center justify-center w-7 h-7 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer';
  const pointer = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  return (
    <aside
      ref={panelRef as React.RefObject<HTMLElement>}
      data-help-panel
      data-own-find
      data-mode={win.mode}
      data-dodge={dodge.how === 'home' ? undefined : dodge.how}
      data-dragging={dragging ? '' : undefined}
      tabIndex={-1}
      className={`pz-float pz-help pz-help-win fixed z-50 bg-slate-950/98 shadow-2xl flex flex-col outline-none ${
        floating ? 'border border-slate-700 rounded-xl overflow-hidden' : 'right-0 w-full max-w-[520px] border-l border-slate-700'
      }`}
      style={{
        ...(away
          ? { left: dodge.rect.x, top: dodge.rect.y, width: dodge.rect.w, height: dodge.rect.h, right: 'auto', bottom: 'auto', maxWidth: 'none' }
          : floating
            ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h }
            : { top: 'calc(3.5rem + var(--pz-taskbar-top, 0px))', bottom: 'var(--pz-taskbar-bottom, 0px)' }),
        ...(lit ? { zIndex: SPOT_Z + 1 } : z ? { zIndex: z } : {}),
      }}
      onPointerDownCapture={onFront}
      onFocusCapture={onFront}
      role="dialog"
      aria-label={t('help.title')}
    >
      <div
        className={`pz-help-bar flex items-center gap-1 py-1.5 border-b border-slate-800 ${floating ? 'px-3 cursor-move select-none' : 'pl-7 pr-2'}`}
        onPointerDown={floating ? begin('move') : undefined}
        {...(floating ? pointer : {})}
      >
        <HelpCircle className="pz-help-icon w-4 h-4 shrink-0" aria-hidden="true" />
        <h2 className="pz-section-title flex-1 min-w-0 truncate pl-1 text-sm font-bold text-slate-100">{t('help.title')}</h2>
        <HelpMoreMenu items={more} btn={btn} />
        {floating && (
          <button type="button" data-tone="neutral" data-move onKeyDown={keys('move')} className={`${btn} cursor-move`} title={t('help.move')} aria-label={t('help.move')}>
            <GripHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button type="button" data-tone="neutral" onClick={onMinimise} className={btn} title={t('help.minimise')} aria-label={t('help.minimise')}>
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-tone="neutral"
          onClick={() => onWin({ ...win, mode: floating ? 'docked' : 'floating', rect: floating ? win.rect : clampHelpRect(rect, viewport()) })}
          className={btn}
          title={floating ? t('help.dock') : t('help.detach')}
          aria-label={floating ? t('help.dock') : t('help.detach')}
        >
          {floating ? <PanelRight className="w-4 h-4" aria-hidden="true" /> : <PictureInPicture2 className="w-4 h-4" aria-hidden="true" />}
        </button>
        <button type="button" data-tone="neutral" onClick={onClose} className={btn} title={t('help.close')} aria-label={t('help.close')}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {top && <div className="pz-help-top shrink-0 px-5 pt-3 pb-2 border-b border-slate-800">{top}</div>}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>
      {floating && (
        <button
          type="button"
          className="pz-help-grip"
          onPointerDown={begin('size')}
          {...pointer}
          onKeyDown={keys('size')}
          title={t('help.resize')}
          aria-label={t('help.resize')}
        >
          <MoveDiagonal2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
};

/** The minimised help: a small tab on the right edge; a click brings it back. */
export const HelpTab: React.FC<{ onRestore: () => void; tabRef: React.RefObject<HTMLButtonElement | null> }> = ({ onRestore, tabRef }) => {
  const { t } = useTranslation();
  return (
    <button ref={tabRef} type="button" onClick={onRestore} className="pz-float pz-help-tab" title={t('help.restore')} aria-label={t('help.restore')}>
      <HelpCircle className="w-4 h-4" aria-hidden="true" />
      <span>{t('help.title')}</span>
    </button>
  );
};
