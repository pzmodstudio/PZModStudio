import React, { useCallback, useState } from 'react';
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
  const show = useCallback(
    (el: HTMLElement, label: string) => {
      const r = el.getBoundingClientRect();
      const mid = r.left + r.width / 2;
      const pos = mid < EDGE ? { left: Math.max(8, r.left) } : mid > window.innerWidth - EDGE ? { right: Math.max(8, window.innerWidth - r.right) } : { center: mid };
      setTip({ label, pos, y: side === 'bottom' ? r.top - 8 : r.bottom + 8 });
    },
    [side],
  );
  const hide = useCallback(() => setTip(null), []);
  const bind = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget, label),
    onFocus: (e: React.FocusEvent<HTMLElement>) => show(e.currentTarget, label),
    onMouseLeave: hide,
    onBlur: hide,
  });
  const node = tip ? (
    <div
      role="tooltip"
      style={{ ...('center' in tip.pos ? { left: tip.pos.center } : tip.pos), top: tip.y }}
      className={`pz-float pz-taskbar-tip fixed z-[95] pointer-events-none max-w-[18rem] px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-100 shadow-lg whitespace-pre-line ${'center' in tip.pos ? '-translate-x-1/2' : ''} ${side === 'bottom' ? '-translate-y-full' : ''}`}
    >
      {tip.label}
    </div>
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
