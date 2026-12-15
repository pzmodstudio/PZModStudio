/**
 * Where a tooltip goes so that all of it stays inside the window (Tip.tsx, the folded column's tips).
 *
 * - `below`: under the anchor, its left edge on the anchor's; above when there is no room below and
 *   there is above.
 * - `right`: beside the anchor, centred on it; on its left when there is no room on the right.
 * Then it is shifted left/right and up/down into the window, and when it is taller than the room it
 * has (a long text in a small window), it gets that height and scrolls: the last resort.
 */

export interface TipRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface TipSize {
  width: number;
  height: number;
}

export interface TipPlace {
  left: number;
  top: number;
  /** Set when the tip is taller than the room it has: it scrolls in this height. */
  maxHeight?: number;
  /** Where it ended up against the anchor. */
  side: 'below' | 'above' | 'right' | 'left';
}

export interface TipPlaceOptions {
  /** Where it opens first. */
  prefer: 'below' | 'right';
  /** Space between the anchor and the tip. */
  gap?: number;
  /** Space kept between the tip and the window's edges. */
  margin?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
const ok = (n: number) => (Number.isFinite(n) ? n : 0);

export const placeTip = (anchor: TipRect, tip: TipSize, view: TipSize, { prefer, gap = 6, margin = 8 }: TipPlaceOptions): TipPlace => {
  const vw = Math.max(0, ok(view.width));
  const vh = Math.max(0, ok(view.height));
  const w = Math.max(0, ok(tip.width));
  const h = Math.max(0, ok(tip.height));
  const roomH = Math.max(0, vh - 2 * margin);
  const roomW = Math.max(0, vw - 2 * margin);
  /** Left/top kept inside the window (a box wider/taller than the room starts at the margin). */
  const fitX = (x: number) => (w >= roomW ? margin : clamp(x, margin, vw - margin - w));
  const fitY = (y: number) => (h >= roomH ? margin : clamp(y, margin, vh - margin - h));

  if (prefer === 'below') {
    const left = fitX(anchor.left);
    const below = vh - margin - (anchor.bottom + gap);
    const above = anchor.top - gap - margin;
    if (h <= below) return { left, top: anchor.bottom + gap, side: 'below' };
    if (h <= above) return { left, top: anchor.top - gap - h, side: 'above' };
    // Fits on neither side of the anchor: the bigger side, shifted into the window; scrolls when taller than the window.
    if (h > roomH) return { left, top: margin, maxHeight: roomH, side: below >= above ? 'below' : 'above' };
    return below >= above ? { left, top: fitY(anchor.bottom + gap), side: 'below' } : { left, top: fitY(anchor.top - gap - h), side: 'above' };
  }

  const mid = (anchor.top + anchor.bottom) / 2;
  const right = vw - margin - (anchor.right + gap);
  const leftRoom = anchor.left - gap - margin;
  const side: TipPlace['side'] = w <= right || right >= leftRoom ? 'right' : 'left';
  const left = fitX(side === 'right' ? anchor.right + gap : anchor.left - gap - w);
  if (h > roomH) return { left, top: margin, maxHeight: roomH, side };
  return { left, top: fitY(mid - h / 2), side };
};
