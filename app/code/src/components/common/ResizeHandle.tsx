import React, { useCallback, useRef, useState } from 'react';
import { parseStoredSize } from '../../utils/panelSize';

/** A dragged size kept in localStorage under `key`; null means the panel's default. */
export const usePanelSize = (key: string, min: number, max: number) => {
  const [size, setSizeState] = useState<number | null>(() => parseStoredSize(localStorage.getItem(key), min, max));
  const setSize = useCallback(
    (next: number | null) => {
      setSizeState(next);
      if (next == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(next));
    },
    [key],
  );
  return [size, setSize] as const;
};

interface ResizeHandleProps {
  /** 'x' drags left/right (a column split), 'y' drags up/down (a panel's height). */
  axis: 'x' | 'y';
  /** The size in px when the drag or key press starts. */
  getSize: () => number;
  /** The new size in px; the owner clamps and keeps it. */
  setSize: (px: number) => void;
  onReset: () => void;
  title: string;
  label: string;
  /** Must give the display (`flex`, or e.g. `hidden lg:flex`). */
  className?: string;
  step?: number;
}

/** A visible grip between two panels: drag it, use the arrow keys, double-click for the default. */
export const ResizeHandle: React.FC<ResizeHandleProps> = ({ axis, getSize, setSize, onReset, title, label, className = 'flex', step = 24 }) => {
  const drag = useRef<{ start: number; from: number } | null>(null);
  const [active, setActive] = useState(false);
  const pos = (e: React.PointerEvent) => (axis === 'x' ? e.clientX : e.clientY);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start: pos(e), from: getSize() };
    setActive(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setSize(drag.current.from + pos(e) - drag.current.start);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    setActive(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
    const fwd = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
    if (e.key === back || e.key === fwd) {
      e.preventDefault();
      setSize(getSize() + (e.key === fwd ? step : -step));
    } else if (e.key === 'Enter' || e.key === 'Home') {
      e.preventDefault();
      onReset();
    }
  };

  const horizontal = axis === 'x';
  return (
    <div
      role="separator"
      aria-orientation={horizontal ? 'vertical' : 'horizontal'}
      aria-label={label}
      title={title}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={`group items-center justify-center shrink-0 touch-none select-none outline-none ${
        horizontal ? 'cursor-col-resize' : 'cursor-row-resize'
      } ${className}`}
    >
      <div
        className={`rounded-full transition-colors group-hover:bg-emerald-500/70 group-focus-visible:bg-emerald-400 ${active ? 'bg-emerald-400' : 'bg-slate-700'} ${
          horizontal ? 'w-1 h-12' : 'h-1 w-12'
        }`}
      />
    </div>
  );
};
