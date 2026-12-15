import { useLayoutEffect, useState } from 'react';

export interface PopPlace {
  left: number;
  top: number;
  maxHeight: number;
}

const MARGIN = 8;
const BELOW_TOP = 36;
const MAX_HEIGHT = 560;

export const placePop = (card: { left: number; top: number; right: number }, pop: { width: number; height: number }, view: { width: number; height: number }): PopPlace => {
  const maxHeight = Math.min(MAX_HEIGHT, view.height - MARGIN * 2);
  const height = Math.min(pop.height, maxHeight);
  const left = Math.max(MARGIN, Math.min(card.right - pop.width - MARGIN, view.width - pop.width - MARGIN));
  const top = Math.max(MARGIN, Math.min(card.top + BELOW_TOP, view.height - height - MARGIN));
  return { left, top, maxHeight };
};

export function usePopPlace(open: boolean, card: { current: HTMLElement | null }, pop: { current: HTMLElement | null }) {
  const [place, setPlace] = useState<PopPlace | null>(null);
  useLayoutEffect(() => {
    if (!open) return setPlace(null);
    const measure = () => {
      const c = card.current?.getBoundingClientRect();
      const p = pop.current;
      if (!c || !p) return;
      setPlace(placePop(c, { width: p.offsetWidth, height: p.scrollHeight + p.offsetHeight - p.clientHeight }, { width: window.innerWidth, height: window.innerHeight }));
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' || !pop.current ? null : new ResizeObserver(measure);
    if (pop.current) watch?.observe(pop.current);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, card, pop]);
  return place;
}
