import { rowWindow } from '../../utils/modItem';

export interface Slice {
  start: number;
  end: number;
  paddingTop: number;
  paddingBottom: number;
}

export const sliceOf = (scrollTop: number, viewHeight: number, pitch: number, count: number, pinned: number[], overscan: number): Slice => {
  const base = rowWindow(scrollTop, viewHeight, pitch, count, overscan);
  let { start, end } = base;
  for (const p of pinned) {
    if (p < 0 || p >= count) continue;
    start = Math.min(start, p);
    end = Math.max(end, p + 1);
  }
  return { start, end, paddingTop: start * pitch, paddingBottom: (count - end) * pitch };
};
