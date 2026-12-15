/**
 * The taskbar's window preview: attached to the bar like Windows' (a small gap, at the button),
 * every window a thumbnail that fits without a scroll bar: smaller thumbnails first, then more
 * rows, and past what fits a last tile saying how many more there are.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const THUMB_W = 200;
export const MIN_THUMB_W = 120;
export const THUMB_MAX_H = 130;
const THUMB_MIN_H = 56;
/** The panel's inner padding, and between cards. */
const PAD = 6;
const GAP = 6;
/** A card around its thumbnail: padding and border on each side. */
export const CARD_EXTRA = 10;
/** A card's title row and the space under it. */
export const TITLE_H = 28;
/** The panel's own border. */
const BORDER = 2;
const EDGE = 8;
/** Between the bar's edge and the panel: attached, like Windows. */
export const BAR_GAP = 4;
const MAX_ROWS = 3;

/** A window's thumbnail at `width`: its shape, the height capped (the top part shows). */
export const thumbSize = (w: number, h: number, width: number = THUMB_W) => {
  const scale = w > 0 ? width / w : 1;
  const k = width / THUMB_W;
  return { scale, h: Math.max(Math.round(THUMB_MIN_H * k), Math.min(Math.round(THUMB_MAX_H * k), Math.round(h * scale))) };
};

export interface PeekGrid {
  /** Each thumbnail's width. */
  thumbW: number;
  cols: number;
  rows: number;
  /** Windows shown as thumbnails; `more` past them, said by the last tile. */
  shown: number;
  more: number;
  /** The panel's whole width. */
  width: number;
}

const cardW = (tw: number) => tw + CARD_EXTRA;
const cardH = (tw: number) => TITLE_H + Math.round((THUMB_MAX_H * tw) / THUMB_W) + CARD_EXTRA;

/**
 * How `count` thumbnails fit in `roomW` x `roomH` (the screen beside the bar): one row at full
 * size when they fit, else smaller (down to MIN_THUMB_W), else more rows (up to three), else the
 * last place says "+N".
 */
export const peekGrid = (count: number, roomW: number, roomH: number): PeekGrid => {
  const n = Math.max(1, count);
  const inner = roomW - EDGE * 2 - PAD * 2 - BORDER;
  const colsAt = (tw: number) => Math.max(1, Math.floor((inner + GAP) / (cardW(tw) + GAP)));
  let tw = THUMB_W;
  while (tw > MIN_THUMB_W && colsAt(tw) < n) tw -= 10;
  // Narrower than one card: the card shrinks to the screen.
  if (cardW(tw) > inner) tw = Math.max(60, inner - CARD_EXTRA);
  const cols = Math.min(n, colsAt(tw));
  const rowsFit = Math.max(1, Math.floor((roomH - PAD * 2 - BORDER + GAP) / (cardH(tw) + GAP)));
  const rows = Math.min(Math.ceil(n / cols), rowsFit, MAX_ROWS);
  const room = cols * rows;
  const shown = n <= room ? n : room - 1;
  return { thumbW: tw, cols, rows, shown, more: n - shown, width: cols * cardW(tw) + (cols - 1) * GAP + PAD * 2 + BORDER };
};

export interface PeekPlace {
  left: number;
  width: number;
  /** One of the two: distance from the top (top bar) or from the bottom (bottom bar). */
  top?: number;
  bottom?: number;
  /** The little arrow's x inside the panel, pointing at the button's middle. */
  arrow: number;
}

/**
 * Where the panel goes: centred on the button, kept on screen, BAR_GAP off the bar's edge (`edge`:
 * the bar's top for a bottom bar, its bottom for a top bar; the button's own edge without a bar).
 */
export const peekPlacement = (button: Box, side: 'top' | 'bottom', width: number, viewport: { w: number; h: number }, edge?: number): PeekPlace => {
  const w = Math.min(width, viewport.w - EDGE * 2);
  const mid = (button.left + button.right) / 2;
  const left = Math.round(Math.max(EDGE, Math.min(viewport.w - EDGE - w, mid - w / 2)));
  const arrow = Math.round(Math.max(12, Math.min(w - 12, mid - left)));
  return side === 'bottom'
    ? { left, width: w, bottom: Math.round(viewport.h - (edge ?? button.top) + BAR_GAP), arrow }
    : { left, width: w, top: Math.round((edge ?? button.bottom) + BAR_GAP), arrow };
};

/** The room beside the bar for the panel: the screen's height minus the bar side, the gap and a margin. */
export const peekRoom = (button: Box, side: 'top' | 'bottom', viewport: { w: number; h: number }, edge?: number) =>
  side === 'bottom' ? (edge ?? button.top) - BAR_GAP - EDGE : viewport.h - (edge ?? button.bottom) - BAR_GAP - EDGE;
