import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, BookOpen, GripHorizontal, Minus, MoreHorizontal, MoveDiagonal2, X } from 'lucide-react';
import { HelpRect, HelpWindowState, clampHelpRect, defaultHelpRect } from '../components/common/helpWindowState';
import { SPOT_Z, useSpotTarget } from '../components/common/HelpSpotlight';
import { type MenuItem, useContextMenu } from '../components/common/ContextMenu';
import { coversTarget } from './wikiSeeThrough';
import './wikiWindow.css';

const MoreMenu: React.FC<{ items: MenuItem[] }> = ({ items }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  return (
    <button type="button" data-tone="neutral" aria-haspopup="menu" onClick={(e) => showMenu(e, items)} className="pz-btn pz-btn-icon pz-wiki-btn" title={t('help.more')} aria-label={t('help.more')}>
      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
    </button>
  );
};

const viewport = () => {
  const css = getComputedStyle(document.documentElement);
  const bar = (parseFloat(css.getPropertyValue('--pz-taskbar-bottom')) || 0) + (parseFloat(css.getPropertyValue('--pz-taskbar-top')) || 0);
  return { w: window.innerWidth, h: window.innerHeight - bar };
};
const STEP = 20;

export interface WikiNavState {
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
}

type Props = {
  win: HelpWindowState;
  onWin: (next: HelpWindowState, persist?: boolean) => void;
  onClose: () => void;
  onMinimise: () => void;
  more: MenuItem[];
  nav: WikiNavState;
  top?: React.ReactNode;
  children: React.ReactNode;
  panelRef: React.RefObject<HTMLElement | null>;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  z?: number;
  onFront?: () => void;
};

export const WikiFrame: React.FC<Props> = ({ win, onWin, onClose, onMinimise, more, nav, top, children, panelRef, bodyRef, z, onFront }) => {
  const { t } = useTranslation();
  const rect = win.rect ?? defaultHelpRect(viewport());
  const drag = useRef<{ kind: 'move' | 'size'; px: number; py: number; start: HelpRect } | null>(null);
  const [dragging, setDragging] = useState(false);
  const lit = useSpotTarget();

  useEffect(() => {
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

  const pointer = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  return (
    <aside
      ref={panelRef as React.RefObject<HTMLElement>}
      data-help-panel
      data-own-find
      data-dragging={dragging ? '' : undefined}
      data-seethrough={coversTarget(rect, lit, dragging) ? '' : undefined}
      tabIndex={-1}
      className="pz-renew pz-float pz-help pz-help-win pz-wiki-win fixed z-50 flex flex-col outline-none overflow-hidden"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, ...(lit ? { zIndex: SPOT_Z + 1 } : z ? { zIndex: z } : {}) }}
      onPointerDownCapture={onFront}
      onFocusCapture={onFront}
      role="dialog"
      aria-label={t('help.title')}
    >
      <div className="pz-help-bar pz-wiki-bar flex items-center gap-1 py-1.5 px-3 cursor-move select-none" onPointerDown={begin('move')} {...pointer}>
        <button type="button" data-tone="neutral" onClick={nav.onBack} disabled={!nav.canBack} className="pz-btn pz-btn-icon pz-wiki-btn" title={`${t('wiki.back')} (Alt+←)`} aria-label={t('wiki.back')}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" data-tone="neutral" onClick={nav.onForward} disabled={!nav.canForward} className="pz-btn pz-btn-icon pz-wiki-btn" title={`${t('wiki.forward')} (Alt+→)`} aria-label={t('wiki.forward')}>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
        <BookOpen className="pz-help-icon w-4 h-4 shrink-0 ml-1" aria-hidden="true" />
        <h2 className="pz-section-title pz-wiki-title flex-1 min-w-0 truncate pl-1 text-sm font-bold">{t('help.title')}</h2>
        <MoreMenu items={more} />
        <button type="button" data-tone="neutral" data-move onKeyDown={keys('move')} className="pz-btn pz-btn-icon pz-wiki-btn cursor-move" title={t('help.move')} aria-label={t('help.move')}>
          <GripHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" data-tone="neutral" onClick={onMinimise} className="pz-btn pz-btn-icon pz-wiki-btn" title={t('help.minimise')} aria-label={t('help.minimise')}>
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" data-tone="neutral" onClick={onClose} className="pz-btn pz-btn-icon pz-wiki-btn" title={t('help.close')} aria-label={t('help.close')}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {top && <div className="pz-help-top pz-wiki-top shrink-0 px-5 pt-3 pb-2">{top}</div>}
      <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {children}
      </div>
      <button type="button" className="pz-help-grip" onPointerDown={begin('size')} {...pointer} onKeyDown={keys('size')} title={t('help.resize')} aria-label={t('help.resize')}>
        <MoveDiagonal2 className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </aside>
  );
};

export const WikiTab: React.FC<{ onRestore: () => void; tabRef: React.RefObject<HTMLButtonElement | null> }> = ({ onRestore, tabRef }) => {
  const { t } = useTranslation();
  return (
    <button ref={tabRef} type="button" onClick={onRestore} className="pz-float pz-help-tab" title={t('help.restore')} aria-label={t('help.restore')}>
      <BookOpen className="w-4 h-4" aria-hidden="true" />
      <span>{t('help.title')}</span>
    </button>
  );
};
