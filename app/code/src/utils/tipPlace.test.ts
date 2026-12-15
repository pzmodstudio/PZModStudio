import { describe, expect, it } from 'vitest';
import { placeTip, type TipRect } from './tipPlace';

const VIEW = { width: 1000, height: 700 };
const rect = (left: number, top: number, w: number, h: number): TipRect => ({ left, top, right: left + w, bottom: top + h });
const inside = (p: { left: number; top: number; maxHeight?: number }, w: number, h: number) => {
  expect(p.left).toBeGreaterThanOrEqual(8);
  expect(p.top).toBeGreaterThanOrEqual(8);
  expect(p.left + w).toBeLessThanOrEqual(VIEW.width - 8);
  expect(p.top + (p.maxHeight ?? h)).toBeLessThanOrEqual(VIEW.height - 8);
};

describe('placeTip below (Tip.tsx)', () => {
  it('opens under the anchor, left edges together, when it fits', () => {
    const p = placeTip(rect(100, 100, 40, 20), { width: 200, height: 80 }, VIEW, { prefer: 'below' });
    expect(p).toEqual({ left: 100, top: 126, side: 'below' });
  });

  it('flips above when there is no room below', () => {
    const a = rect(100, 640, 40, 20);
    const p = placeTip(a, { width: 200, height: 120 }, VIEW, { prefer: 'below' });
    expect(p.side).toBe('above');
    expect(p.top + 120).toBe(a.top - 6);
    inside(p, 200, 120);
  });

  it('shifts left at the right edge and right at the left edge', () => {
    expect(placeTip(rect(950, 100, 40, 20), { width: 300, height: 50 }, VIEW, { prefer: 'below' }).left).toBe(1000 - 8 - 300);
    expect(placeTip(rect(-20, 100, 40, 20), { width: 300, height: 50 }, VIEW, { prefer: 'below' }).left).toBe(8);
  });

  it('fits on neither side: the bigger one, moved into the window', () => {
    const p = placeTip(rect(100, 300, 40, 20), { width: 200, height: 400 }, VIEW, { prefer: 'below' });
    expect(p.maxHeight).toBeUndefined();
    inside(p, 200, 400);
  });

  it('taller than the window: the window height, scrolling (the last resort)', () => {
    const p = placeTip(rect(100, 300, 40, 20), { width: 200, height: 900 }, VIEW, { prefer: 'below' });
    expect(p.maxHeight).toBe(700 - 16);
    expect(p.top).toBe(8);
    inside(p, 200, 900);
  });
});

describe('placeTip right (the folded column)', () => {
  it('opens beside the anchor, centred on it', () => {
    const p = placeTip(rect(10, 300, 40, 40), { width: 200, height: 60 }, VIEW, { prefer: 'right', gap: 8 });
    expect(p).toEqual({ left: 58, top: 290, side: 'right' });
  });

  it('a long tip by the Dev switch at the foot of the column stays above the window bottom', () => {
    const a = rect(10, 660, 40, 30);
    const p = placeTip(a, { width: 256, height: 180 }, VIEW, { prefer: 'right', gap: 8 });
    expect(p.side).toBe('right');
    expect(p.top + 180).toBe(700 - 8);
    inside(p, 256, 180);
  });

  it('near the top it is pushed down, not cut', () => {
    const p = placeTip(rect(10, 0, 40, 20), { width: 200, height: 100 }, VIEW, { prefer: 'right' });
    expect(p.top).toBe(8);
  });

  it('goes to the left of the anchor when the right has no room', () => {
    const a = rect(900, 300, 40, 40);
    const p = placeTip(a, { width: 200, height: 60 }, VIEW, { prefer: 'right', gap: 8 });
    expect(p.side).toBe('left');
    expect(p.left + 200).toBe(a.left - 8);
  });

  it('taller than the window: scrolls in the window height', () => {
    const p = placeTip(rect(10, 300, 40, 40), { width: 200, height: 2000 }, VIEW, { prefer: 'right' });
    expect(p).toMatchObject({ top: 8, maxHeight: 684 });
  });

  it('treats what cannot be measured as nothing', () => {
    const p = placeTip(rect(10, 300, 40, 40), { width: Number.NaN, height: Number.NaN }, VIEW, { prefer: 'right' });
    expect(Number.isFinite(p.left) && Number.isFinite(p.top)).toBe(true);
  });
});
