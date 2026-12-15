import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Copy, Minus, MoreHorizontal, Square, X } from 'lucide-react';
import { AppWin, Rect, SnapZone, WIN_MIN, shownRect, zoneAt, zoneRect } from '../../utils/windows';
import { appArea, winBack, winFocus, winMinimise, winPlace, winSnap, winToggleMax } from '../../services/windows';
import { KIND_ICON } from './kinds';
import { menuPanelClosed, useContextMenu } from '../common/ContextMenu';
import { titleBarMenu, windowBodyMenu } from '../common/frameMenus';
import { LOOK_OPEN_EVENT } from '../common/menuLook';
import { pinMenuItem } from '../../services/pins';
import type { PinKind } from '../../utils/pins';
import { WinLookMenu } from './WinLookMenu';
import { useWinFrame } from './useWinFrame';
import './winlook.css';

type Dir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const DIRS: Dir[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

interface Drag {
  kind: 'move' | Dir;
  px: number;
  py: number;
  start: Rect;
  /** Snapped or maximised when the drag began: it floats again once the pointer moves. */
  docked: boolean;
  moved: boolean;
}

interface Props {
  win: AppWin;
  area: Rect;
  z: number;
  front: boolean;
  onClose: () => void;
  onSnapped: (zone: SnapZone) => void;
  frameRef: (el: HTMLElement | null) => void;
  children: React.ReactNode;
}

const resize = (s: Rect, dir: Dir, dx: number, dy: number): Rect => {
  let { x, y, w, h } = s;
  if (dir.includes('e')) w = Math.max(WIN_MIN.w, s.w + dx);
  if (dir.includes('s')) h = Math.max(WIN_MIN.h, s.h + dy);
  if (dir.includes('w')) {
    w = Math.max(WIN_MIN.w, s.w - dx);
    x = s.x + s.w - w;
  }
  if (dir.includes('n')) {
    h = Math.max(WIN_MIN.h, s.h - dy);
    y = s.y + s.h - h;
  }
  return { x, y, w, h };
};

/** One window: title bar to drag (snaps at the edges), edges and corners to resize, Windows' three buttons. */
export const AppWindow: React.FC<Props> = ({ win, area, z, front, onClose, onSnapped, frameRef, children }) => {
  const { t } = useTranslation();
  const drag = useRef<Drag | null>(null);
  const [live, setLive] = useState<Rect | null>(null);
  const [zone, setZone] = useState<SnapZone | null>(null);
  const rect = live ?? shownRect(win, area);
  const Icon = KIND_ICON[win.kind];
  const maxed = win.state === 'maximised';
  const titleId = `pz-win-title-${win.id}`;
  const showMenu = useContextMenu();
  const [lookOpen, setLookOpen] = useState(false);
  const lookBtn = useRef<HTMLButtonElement>(null);
  const frame = useWinFrame(win);
  // A right-click inside it on something with no look of its own: its "Look…" opens this window's (menuLook).
  const hasLook = frame !== undefined;
  useEffect(() => {
    if (!hasLook) return;
    const open = (e: Event) => (e as CustomEvent<string>).detail === win.id && setLookOpen(true);
    window.addEventListener(LOOK_OPEN_EVENT, open);
    return () => window.removeEventListener(LOOK_OPEN_EVENT, open);
  }, [hasLook, win.id]);
  const subject = { label: win.title, icon: Icon, image: win.thumb && /^https:\/\//.test(win.thumb) ? win.thumb : null };
  const barActions = { maxed, canBack: win.back.length > 0, onBack: () => winBack(win.id), onMinimise: () => winMinimise(win.id), onToggleMax: () => winToggleMax(win.id), onClose };
  // Right-click on the window's empty background (what inside has a menu of its own keeps it):
  // its look, then what its title bar offers, and pinning what it shows.
  const pinnable = win.kind === 'mod' || win.kind === 'profile' || win.kind === 'workshop' || win.kind === 'collection';
  const bodyMenu = (e: React.MouseEvent) =>
    showMenu(
      e,
      windowBodyMenu(t, { ...barActions, onLook: frame !== undefined ? () => setLookOpen(true) : undefined, pin: pinnable ? pinMenuItem({ kind: win.kind as PinKind, id: win.target, name: win.title }) : null }),
      subject,
    );

  const begin = (kind: Drag['kind']) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if (kind === 'move' && (e.target as Element).closest('button')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    winFocus(win.id);
    drag.current = { kind, px: e.clientX, py: e.clientY, start: rect, docked: maxed || !!win.snap, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    d.moved = true;
    if (d.kind !== 'move') return setLive(resize(d.start, d.kind, dx, dy));
    if (d.docked) {
      // Out of its snap or maximise: its floating size, held at the same spot of the title bar.
      const f = win.rect;
      const ratio = (d.px - d.start.x) / d.start.w;
      d.start = { ...f, x: d.px - f.w * ratio, y: d.py - 16 };
      d.docked = false;
    }
    setLive({ ...d.start, x: d.start.x + dx, y: d.start.y + dy });
    setZone(zoneAt({ x: e.clientX, y: e.clientY }, appArea()));
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const placed = live;
    setLive(null);
    const z_ = zone;
    setZone(null);
    if (!d.moved || !placed) return;
    if (d.kind === 'move' && z_) {
      winSnap(win.id, z_);
      onSnapped(z_);
    } else winPlace(win.id, placed);
  };
  const pointer = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  const btn = 'pz-win-btn w-8 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-700/70 cursor-pointer';
  const shown = live ? { ...live, y: Math.max(area.y, live.y) } : rect;
  return (
    <>
      {zone && <div className="pz-win-preview fixed pointer-events-none rounded-xl" style={{ ...box(zoneRect(zone, appArea())), zIndex: z }} aria-hidden="true" />}
      <section
        ref={frameRef}
        data-app-window={win.id}
        data-front={front || undefined}
        data-state={win.state}
        data-snap={win.snap ?? undefined}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        tabIndex={-1}
        hidden={win.state === 'minimised'}
        onPointerDownCapture={() => !front && winFocus(win.id)}
        onFocusCapture={() => !front && winFocus(win.id)}
        data-surface={frame?.surface}
        data-look-owner={frame !== undefined ? 'window' : undefined}
        className={`pz-win fixed flex flex-col bg-slate-950 border border-slate-700 shadow-2xl outline-none overflow-hidden ${maxed ? '' : 'rounded-xl'}${frame ? ` pz-win-looked${frame.ink ? ' pz-win-ink' : ''}` : ''}`}
        style={{ ...box(shown), zIndex: z, ...frame?.style }}
      >
        <header
          className="pz-win-bar flex items-center gap-1.5 h-9 pl-2.5 pr-1 border-b border-slate-800 bg-slate-900/90 select-none cursor-default shrink-0"
          onPointerDown={begin('move')}
          onDoubleClick={(e) => !(e.target as Element).closest('button') && winToggleMax(win.id)}
          onContextMenu={(e) => showMenu(e, titleBarMenu(t, barActions), subject)}
          {...pointer}
        >
          {win.back.length > 0 && (
            <button type="button" onClick={() => winBack(win.id)} className={btn} title={t('windows.back')} aria-label={t('windows.back')}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <Icon className="pz-win-icon w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 id={titleId} className="flex-1 min-w-0 truncate text-xs font-bold text-slate-200">
            {win.title}
          </h2>
          {frame !== undefined && (
            <button
              ref={lookBtn}
              type="button"
              data-look-btn
              onClick={() => setLookOpen((o) => !o)}
              className={btn}
              title={t('windows.look.button')}
              aria-label={t('windows.look.button')}
              aria-expanded={lookOpen}
              aria-haspopup="dialog"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={() => winMinimise(win.id)} className={btn} title={t('windows.minimise')} aria-label={t('windows.minimise')} aria-keyshortcuts="Control+ArrowDown">
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => winToggleMax(win.id)} className={btn} title={maxed ? t('windows.restore') : t('windows.maximise')} aria-label={maxed ? t('windows.restore') : t('windows.maximise')} aria-keyshortcuts="Control+ArrowUp">
            {maxed ? <Copy className="w-3.5 h-3.5 -scale-x-100" aria-hidden="true" /> : <Square className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button type="button" onClick={onClose} className={`${btn} pz-win-close hover:!bg-rose-600 hover:!text-white`} title={t('windows.close')} aria-label={t('windows.close')} aria-keyshortcuts="Control+W">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>
        <div data-win-body data-menu-subject="window" data-menu-label={win.title} className="flex-1 min-h-0 overflow-auto" onContextMenu={(e) => bodyMenu(e)}>
          {children}
        </div>
        {lookOpen && (
          <WinLookMenu
            win={win}
            onClose={(back) => {
              setLookOpen(false);
              menuPanelClosed(!!back);
              if (back) lookBtn.current?.focus();
            }}
          />
        )}
        {!maxed && DIRS.map((d) => <div key={d} className={`pz-win-edge pz-win-edge-${d}`} onPointerDown={begin(d)} {...pointer} aria-hidden="true" />)}
      </section>
    </>
  );
};

const box = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
