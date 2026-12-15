import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { placeTip, type TipPlace, type TipRect } from '../../utils/tipPlace';
import { focusShowsTip, useTipGuard } from './tipGuard';

interface Tip {
  label: string;
  anchor: TipRect;
}

/**
 * The tip box: beside the icon, centred on it, then moved so all of it stays in the window (the Dev
 * switch sits at the foot of the column: centred on it, its tip ran off the bottom). utils/tipPlace.ts.
 */
const RailTipBox: React.FC<{ tip: Tip }> = ({ tip }) => {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<TipPlace | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    setPos(placeTip(tip.anchor, { width: b.width, height: Math.max(b.height, el.scrollHeight) }, { width: window.innerWidth, height: window.innerHeight }, { prefer: 'right', gap: 8 }));
  }, [tip]);
  return (
    <div
      ref={box}
      role="tooltip"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxHeight, overflowY: pos?.maxHeight ? 'hidden' : undefined }}
      className="pz-tooltip pz-float fixed z-[60] pointer-events-none max-w-[16rem] px-2 py-1 bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-100 shadow-lg whitespace-pre-line"
    >
      {tip.label}
    </div>
  );
};

/** A name beside an icon of the folded column, on hover and on keyboard focus. */
export function useRailTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const show = useCallback((el: HTMLElement, label: string) => {
    anchor.current = el;
    const r = el.getBoundingClientRect();
    setTip({ label, anchor: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } });
  }, []);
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
  const node = tip ? <RailTipBox tip={tip} /> : null;
  return { bind, hide, node };
}
