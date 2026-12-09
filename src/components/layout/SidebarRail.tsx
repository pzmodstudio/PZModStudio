import React, { useCallback, useState } from 'react';

interface Tip {
  label: string;
  top: number;
  left: number;
}

/** A name beside an icon of the folded column, on hover and on keyboard focus. */
export function useRailTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const show = useCallback((el: HTMLElement, label: string) => {
    const r = el.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2, left: r.right + 8 });
  }, []);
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
      style={{ top: tip.top, left: tip.left }}
      className="pz-float fixed z-[60] -translate-y-1/2 pointer-events-none max-w-[16rem] px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-100 shadow-lg whitespace-pre-line"
    >
      {tip.label}
    </div>
  ) : null;
  return { bind, hide, node };
}
