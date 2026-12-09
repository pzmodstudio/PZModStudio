import { describe, expect, it } from 'vitest';
import { BAR_GAP, CARD_EXTRA, MIN_THUMB_W, THUMB_MAX_H, THUMB_W, peekGrid, peekPlacement, peekRoom, thumbSize } from './winPeek';

const vp = { w: 1600, h: 900 };
const btnTop = { left: 400, top: 6, right: 436, bottom: 38 };
const btnBottom = { left: 400, top: 862, right: 436, bottom: 894 };

describe('taskbar window preview: where', () => {
  it('sits just under a top bar, centred on the button', () => {
    const p = peekPlacement(btnTop, 'top', 212, vp, 44);
    expect(p.top).toBe(44 + BAR_GAP);
    expect(p.bottom).toBeUndefined();
    expect(p.left + p.width / 2).toBeCloseTo(418, 0);
    expect(p.left + p.arrow).toBeCloseTo(418, 0);
  });

  it('sits just above a bottom bar, off its edge, not off the button', () => {
    const p = peekPlacement(btnBottom, 'bottom', 212, vp, 856);
    expect(p.bottom).toBe(900 - 856 + BAR_GAP);
    expect(p.top).toBeUndefined();
    // No bar measured (the corner dock): off the button itself.
    expect(peekPlacement(btnBottom, 'bottom', 212, vp).bottom).toBe(900 - 862 + BAR_GAP);
  });

  it('stays on screen near the edges, the arrow still at the button', () => {
    const p = peekPlacement({ left: 2, top: 6, right: 34, bottom: 38 }, 'top', 640, vp, 44);
    expect(p.left).toBe(8);
    expect(p.left + p.arrow - 18).toBeLessThanOrEqual(4);
    const q = peekPlacement({ left: 1570, top: 6, right: 1598, bottom: 38 }, 'top', 640, vp, 44);
    expect(q.left + q.width).toBeLessThanOrEqual(1592);
  });

  it('measures the room beside the bar', () => {
    expect(peekRoom(btnBottom, 'bottom', vp, 856)).toBe(856 - BAR_GAP - 8);
    expect(peekRoom(btnTop, 'top', vp, 44)).toBe(900 - 44 - BAR_GAP - 8);
  });
});

describe('taskbar window preview: no scroll bar', () => {
  const fits = (g: ReturnType<typeof peekGrid>, w: number, h: number) => {
    expect(g.width).toBeLessThanOrEqual(w - 16);
    const cardH = 28 + Math.round((THUMB_MAX_H * g.thumbW) / THUMB_W) + CARD_EXTRA;
    expect(g.rows * cardH + (g.rows - 1) * 6 + 14).toBeLessThanOrEqual(h);
  };
  it('one row at full size when it fits, the panel exactly as wide as its cards', () => {
    const g = peekGrid(3, 1600, 800);
    expect(g).toMatchObject({ thumbW: THUMB_W, cols: 3, rows: 1, shown: 3, more: 0 });
    expect(g.width).toBe(3 * (THUMB_W + CARD_EXTRA) + 2 * 6 + 12 + 2);
  });
  it('shrinks the thumbnails before adding a row', () => {
    const g = peekGrid(8, 1600, 800);
    expect(g.rows).toBe(1);
    expect(g.thumbW).toBeLessThan(THUMB_W);
    expect(g.thumbW).toBeGreaterThanOrEqual(MIN_THUMB_W);
    fits(g, 1600, 800);
  });
  it('wraps into rows when even small ones do not fit in one', () => {
    const g = peekGrid(14, 1200, 800);
    expect(g.thumbW).toBe(MIN_THUMB_W);
    expect(g.rows).toBe(2);
    expect(g.shown).toBe(14);
    fits(g, 1200, 800);
  });
  it('past what fits, the last place says how many more', () => {
    const g = peekGrid(40, 1200, 400);
    expect(g.shown + g.more).toBe(40);
    expect(g.more).toBeGreaterThan(0);
    expect(g.shown).toBe(g.cols * g.rows - 1);
    fits(g, 1200, 400);
  });
  it('a narrow screen still gets one card that fits', () => {
    const g = peekGrid(2, 200, 600);
    expect(g.cols).toBe(1);
    expect(g.width).toBeLessThanOrEqual(200 - 16);
  });
  it('keeps the window shape in the thumbnail, scaled with its width', () => {
    expect(thumbSize(800, 400)).toEqual({ scale: 0.25, h: 100 });
    expect(thumbSize(400, 900).h).toBe(THUMB_MAX_H);
    expect(thumbSize(800, 400, 120)).toEqual({ scale: 0.15, h: 60 });
  });
});
