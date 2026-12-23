import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointer, RefObject } from 'react';
import { adjust, extent, project, placeOne, fitBelow, type Box, type Positions } from './hubDrag';
import type { BoardLayout } from './hubLayout';
import type { CardSize } from './hubWidgets';

export function useCanvas(grid: RefObject<HTMLDivElement | null>, board: BoardLayout, ids: string[], width: number, save: (b: BoardLayout) => void) {
  const key = width <= 620 ? 'narrow' : 'canvas';
  const boxes = project(board[key], ids, width);
  const [preview, show] = useState<{ id: string; box: Box; blocked: boolean } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const signature = ids.join(',');
  useLayoutEffect(() => () => stop.current?.(), [width, signature, board]);
  const measure = () => {
    const original: Positions = {};
    const el = grid.current!;
    const origin = el.getBoundingClientRect();
    for (const child of el.querySelectorAll<HTMLElement>(':scope > [data-hub-id]')) {
      const r = child.getBoundingClientRect();
      const id = child.dataset.hubId!;
      original[id] = boxes[id] ?? { left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height };
    }
    return original;
  };
  const commit = (next: Positions, base = board) => {
    const hidden = project(board[key], Object.keys(board[key]?.boxes ?? {}).filter(id => !ids.includes(id)), width);
    save({ ...base, [key]: { width, boxes: { ...hidden, ...next } } });
  };
  const preset = (id: string, size: CardSize, base: BoardLayout) => {
    const original = measure();
    const w = (width + 16) * ({ s: 4, m: 6, l: 8, xl: 12 }[size] / 12) - 16;
    const box = { ...original[id], width: w, left: Math.min(original[id].left, width - w) };
    commit({ ...original, [id]: fitBelow(original, id, box) }, base);
  };
  const start = (e: ReactPointer, id: string, edge = '') => {
    if (board.frozen || !grid.current || !e.isPrimary || e.button !== 0 || stop.current) return;
    e.preventDefault();
    const el = grid.current;
    const original = measure();
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const pointer = e.pointerId;
    const handle = e.currentTarget;
    handle.setPointerCapture(pointer);
    let next: Positions | undefined;
    let last: PointerEvent | undefined;
    let timer = 0;
    let scroller = el.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      last = event;
      const rect = el.getBoundingClientRect();
      const dx = event.clientX - rect.left - x, dy = event.clientY - rect.top - y;
      if (Math.hypot(dx, dy) < 3) {
        next = undefined;
        show(null);
        return;
      }
      const dest = adjust(original[id], edge, dx, dy, width, event.altKey);
      next = placeOne(original, id, dest);
      show({ id, box: dest, blocked: !next });
    };
    const scroll = () => {
      if (last && scroller) {
        const bounds = scroller.getBoundingClientRect();
        const step = last.clientY > bounds.bottom - 38 ? 12 : last.clientY < bounds.top + 38 ? -12 : 0;
        if (step) {
          const before = scroller.scrollTop;
          scroller.scrollTop += step;
          if (scroller.scrollTop !== before) move(last);
        }
      }
      timer = requestAnimationFrame(scroll);
    };
    const cancel = () => {
      stop.current = null;
      cancelAnimationFrame(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', escape, true);
      handle.removeEventListener('lostpointercapture', cancel);
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
      show(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        cancel();
      }
    };
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      move(event);
      cancel();
      if (next) commit(next);
    };
    stop.current = cancel;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape, true);
    handle.addEventListener('lostpointercapture', cancel);
    timer = requestAnimationFrame(scroll);
  };
  return { boxes, start, preset, preview, height: extent(boxes) };
}
