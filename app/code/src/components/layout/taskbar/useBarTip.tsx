import React, { useCallback, useRef, useState } from 'react';
import { focusShowsTip, useTipGuard } from '../tipGuard';
import { createPortal } from 'react-dom';
import type { MenuEvent } from '../../common/ContextMenu';

interface Tip {
  label: string;
  /** Centred on the icon, or held to the window's edge near it. */
  pos: { left: number } | { right: number } | { center: number };
  y: number;
}
const EDGE = 160;
/** A name over (bottom bar) or under (top bar) an icon of the bar, on hover and on keyboard focus. */
export function useBarTip(side: 'bottom' | 'top') {
  const [tip, setTip] = useState<Tip | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const show = useCallback(
    (el: HTMLElement, label: string) => {
      anchor.current = el;
      const r = el.getBoundingClientRect();
      const mid = r.left + r.width / 2;
      const pos = mid < EDGE ? { left: Math.max(8, r.left) } : mid > window.innerWidth - EDGE ? { right: Math.max(8, window.innerWidth - r.right) } : { center: mid };
      setTip({ label, pos, y: side === 'bottom' ? r.top - 8 : r.bottom + 8 });
    },
    [side],
  );
  const hide = useCallback(() => {
    anchor.current = null;
    setTip(null);
  }, []);
  useTipGuard(!!tip, anchor, hide);
  const bind = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget, label),
    onFocus: (e: React.FocusEvent<HTMLElement>) => focusShowsTip(e.currentTarget) && show(e.currentTarget, label),
    onMouseLeave: hide,
    onBlur: hide,
  });
  // On document.body: a bar with a transform or backdrop filter makes `fixed` relative to itself,
  // which put the tip far from its icon.
  const node = tip ? createPortal(
    <div
      role="tooltip"
      style={{ ...('center' in tip.pos ? { left: tip.pos.center } : tip.pos), top: tip.y }}
      className={`pz-tooltip pz-float pz-taskbar-tip fixed z-[95] pointer-events-none max-w-[18rem] px-2 py-1 bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-100 shadow-lg whitespace-pre-line ${'center' in tip.pos ? '-translate-x-1/2' : ''} ${side === 'bottom' ? '-translate-y-full' : ''}`}
    >
      {tip.label}
    </div>,
    document.body,
  ) : null;
  return { bind, hide, node };
}

/**
 * Opens a menu of about `rows` items by a bar button (click or keyboard): the list beside it,
 * toward the window; with Radial chosen, a mouse click gets the ring around the pointer.
 */
export const menuEventAt = (e: React.MouseEvent<HTMLElement>, side: 'bottom' | 'top', rows: number): MenuEvent => {
  const r = e.currentTarget.getBoundingClientRect();
  return {
    clientX: r.left,
    clientY: side === 'bottom' ? Math.max(8, r.top - 12 - rows * 30) : r.bottom + 4,
    type: e.type,
    detail: e.detail,
    target: e.target,
    pointer: { x: e.clientX, y: e.clientY },
    preventDefault: () => e.preventDefault(),
    stopPropagation: () => e.stopPropagation(),
  } as unknown as MenuEvent;
};
