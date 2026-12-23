import { describe, expect, it } from 'vitest';
import { adjust, project, placeOne, fitBelow } from './hubDrag';
import { parseHubLayouts } from './hubLayout';

const r = { left: 100, top: 100, width: 320, height: 200 };

describe('free placement', () => {
  it('moves independently in two axes with an optional one pixel step', () => {
    expect(adjust(r, '', 9, 17, 800)).toEqual({ ...r, left: 108, top: 116 });
    expect(adjust(r, '', 9, 17, 800, true)).toEqual({ ...r, left: 109, top: 117 });
    expect(adjust(r, '', 990, -400, 800)).toEqual({ ...r, left: 480, top: 0 });
  });
  it('preserves the opposite edge on resize', () => {
    expect(adjust(r, 'nw', 120, 120, 800)).toEqual({ top: 180, left: 180, width: 240, height: 120 });
    expect(adjust(r, 'se', 900, 40, 800)).toEqual({ ...r, width: 700, height: 240 });
    for (const edge of ['n','s','e','w','ne','nw','se','sw']) {
      const box = adjust(r, edge, 20, 20, 800);
      expect(box.width).toBe(320 + (edge.includes('e') ? 20 : edge.includes('w') ? -20 : 0));
      expect(box.height).toBe(200 + (edge.includes('s') ? 20 : edge.includes('n') ? -20 : 0));
    }
  });
  it('rejects occupied space without pushing other cards on drag or resize', () => {
    const boxes = { a: r, b: { ...r, top: 330 }, c: { ...r, top: 560 } };
    expect(placeOne(boxes, 'a', { ...r, top: 240 })).toBeUndefined();
    expect(placeOne(boxes, 'a', { ...r, height: 260 })).toBeUndefined();
    const next = placeOne(boxes, 'a', { ...r, left: 500 });
    expect(next?.b).toBe(boxes.b);
    expect(next?.c).toBe(boxes.c);
    expect(next?.a.left).toBe(500);
    expect(fitBelow(boxes, 'a', { ...r, height: 260 }).top).toBe(776);
    expect(boxes.a.top).toBe(100);
  });
  it('restores the layout after a width change and ignores invalid stored values', () => {
    const canvas = { width: 800, boxes: { accounts: r, notes: { ...r, width: -1 } } };
    const b = parseHubLayouts(JSON.stringify({ full: { frozen: true, canvas } })).full;
    expect(b.frozen).toBe(true);
    expect(b.canvas?.boxes).toEqual({ accounts: r });
    expect(project(b.canvas, ['accounts'], 400).accounts.width).toBe(240);
    expect(project(b.canvas, ['accounts'], 800).accounts).toEqual(r);
  });
});
