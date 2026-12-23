import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sliceOf } from './rowSlice';

export const WINDOW_FROM = 100;
const FIRST_PITCH = 64;
const OVERSCAN = 10;
const MIN_PITCH = 20;

export interface RowSlice {
  windowed: boolean;
  start: number;
  end: number;
  paddingTop: number;
  paddingBottom: number;
  setScroller: (el: HTMLDivElement | null) => void;
  listRef: RefObject<HTMLDivElement | null>;
  scrollToIndex: (index: number) => void;
}

export const useRowWindow = (count: number, pinned: number[]): RowSlice => {
  const windowed = count > WINDOW_FROM;
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const [pitch, setPitch] = useState(FIRST_PITCH);
  const latest = useRef({ pitch, windowed });
  latest.current = { pitch, windowed };

  useEffect(() => {
    if (!scroller || !windowed) return;
    const read = () => setView((v) => (v.top === scroller.scrollTop && v.height === scroller.clientHeight ? v : { top: scroller.scrollTop, height: scroller.clientHeight || v.height }));
    let frame: number | null = null;
    const onScroll = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        read();
      });
    };
    read();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    observer?.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      observer?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [scroller, windowed]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const rows = listRef.current?.children;
    if (!windowed || !rows || rows.length < 2) return;
    const measured = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
    if (measured > MIN_PITCH && Math.abs(measured - pitch) > 0.5) setPitch(measured);
  });

  const scrollToIndex = useCallback(
    (index: number) => {
      if (!scroller || !latest.current.windowed) return;
      const step = latest.current.pitch;
      scroller.scrollTop = Math.max(0, index * step - scroller.clientHeight / 2 + step / 2);
      setView({ top: scroller.scrollTop, height: scroller.clientHeight });
    },
    [scroller],
  );

  const slice = windowed ? sliceOf(view.top, view.height, pitch, count, pinned, OVERSCAN) : { start: 0, end: count, paddingTop: 0, paddingBottom: 0 };
  return { windowed, ...slice, setScroller, listRef, scrollToIndex };
};
