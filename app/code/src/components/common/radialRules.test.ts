import { describe, expect, it } from 'vitest';
import { angleToSlot, arrowsToSlot, centreLayout, boxesOverlap, digitToSlot, dragSlot, FILL_ORDER, fitCentre, flattenGroups, LabelBox, layoutRadial, layoutSecondRing, opensAsRing, parseMenuStyle, placeCenter, placeLabels, ringAt, ringBack, ringCount, shortSubject, Slot, SLOTS } from './radialRules';

describe('angleToSlot', () => {
  it('is null inside the dead zone', () => {
    expect(angleToSlot(0, 0)).toBeNull();
    expect(angleToSlot(10, -20)).toBeNull();
    expect(angleToSlot(0, -23.9)).toBeNull();
  });
  it('picks the eight directions, screen y downward', () => {
    const at = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return angleToSlot(Math.sin(r) * 60, -Math.cos(r) * 60);
    };
    expect(SLOTS.map((_, i) => at(i * 45))).toEqual(SLOTS);
    expect(at(22)).toBe('N');
    expect(at(23)).toBe('NE');
    expect(at(-22)).toBe('N');
    expect(at(-23)).toBe('NW');
    expect(at(181)).toBe('S');
  });
});

describe('layoutRadial', () => {
  const it_ = (label: string, slot?: Slot, danger = false) => ({ label, slot, danger });
  const many = (n: number, slot?: Slot) => Array.from({ length: n }, (_, i) => it_(`x${i}`, i === 0 ? slot : undefined));
  const where = (r: { slots: Partial<Record<Slot, { label: string }>> }) => Object.fromEntries(Object.entries(r.slots).map(([s, v]) => [v!.label, s]));

  it('keeps each item in the slot it asks for', () => {
    const r = layoutRadial([it_('open', 'N'), it_('toggle', 'S'), it_('copy id')]);
    expect(r.slots.N?.label).toBe('open');
    expect(r.slots.S?.label).toBe('toggle');
    expect(r.more).toEqual([]);
  });
  it('puts a small menu all on the ring: no More, the unslotted in FILL_ORDER', () => {
    expect(FILL_ORDER).toEqual(['N', 'E', 'S', 'W', 'NE', 'NW', 'SW', 'SE']);
    // A profile pin: one slotted item and the rest without; nothing goes to More.
    const r = layoutRadial([it_('open', 'N'), it_('up'), it_('down'), it_('unpin', 'SE', true)]);
    expect(where(r)).toEqual({ open: 'N', up: 'E', down: 'S', unpin: 'SE' });
    expect(r.more).toEqual([]);
    // Nothing slotted: straight directions first, then the diagonals.
    expect(Object.values(where(layoutRadial(many(8))))).toEqual(FILL_ORDER);
  });
  it('fills the same way every time (stable order)', () => {
    const items = [it_('a'), it_('b', 'W'), it_('c'), it_('d')];
    expect(where(layoutRadial(items))).toEqual(where(layoutRadial([...items])));
    expect(where(layoutRadial(items))).toEqual({ a: 'N', b: 'W', c: 'E', d: 'S' });
  });
  it('lets an unslotted danger item take the remove corner, never N', () => {
    const r = layoutRadial([it_('delete', undefined, true), it_('open')]);
    expect(where(r)).toEqual({ delete: 'SE', open: 'N' });
    const r2 = layoutRadial([it_('delete', 'N', true), it_('rename')]);
    expect(r2.slots.N?.label).toBe('rename');
    expect(r2.slots.SE?.label).toBe('delete');
  });
  it('moves a taken slot to a free one when the menu is small', () => {
    const r = layoutRadial([it_('a', 'W'), it_('b', 'W')]);
    expect(where(r)).toEqual({ a: 'W', b: 'N' });
  });
  it('past eight fills the free slots from More, in list order, before anything waits behind More', () => {
    const items = [it_('open', 'N'), it_('toggle', 'S'), ...many(8).map((i, n) => ({ ...i, label: `m${n}` }))];
    const r = layoutRadial(items);
    expect(where(r)).toEqual({ open: 'N', toggle: 'S', m0: 'E', m1: 'W', m2: 'NE', m3: 'NW', m4: 'SE' });
    expect(r.more.map((i) => i.label)).toEqual(['m5', 'm6', 'm7']);
  });
  it('the mod menu: the empty remove corner takes the first harmless item', () => {
    const slotted = (['N', 'NE', 'E', 'S', 'W', 'NW'] as Slot[]).map((s) => it_(s, s));
    const r = layoutRadial([...slotted, it_('window'), it_('list'), it_('star')]);
    expect(r.slots.SE?.label).toBe('window');
    expect(SLOTS.filter((s) => s !== 'SW').every((s) => r.slots[s])).toBe(true);
    expect(r.more.map((i) => i.label)).toEqual(['list', 'star']);
  });
  it('keeps the remove corner for a menu that removes something', () => {
    const r = layoutRadial([it_('del', undefined, true), ...many(9)]);
    expect(r.slots.SE?.label).toBe('del');
    const fixedDel = layoutRadial([it_('del', 'NW', true), ...many(9)]);
    expect(fixedDel.slots.NW?.label).toBe('del');
    expect(fixedDel.slots.SE).toBeUndefined();
    expect(fixedDel.more.length).toBeGreaterThan(1);
  });
  it('never puts a danger item on N, even with N free', () => {
    const r = layoutRadial(Array.from({ length: 10 }, (_, i) => it_(`d${i}`, undefined, true)));
    expect(r.slots.N).toBeUndefined();
    expect(Object.values(r.slots).every((i) => i!.danger)).toBe(true);
  });
  it('is stable past eight: the same menu, the same places', () => {
    const items = [it_('open', 'N'), it_('del', 'SE', true), ...many(10)];
    expect(where(layoutRadial(items))).toEqual(where(layoutRadial(items.map((i) => ({ ...i })))));
  });
  it('fills seven past eight when nothing has a slot, the rest to More', () => {
    const r = layoutRadial(many(12));
    expect(Object.keys(r.slots)).toHaveLength(7);
    expect(r.slots.SW).toBeUndefined();
    expect(r.more.map((i) => i.label)).toEqual(['x7', 'x8', 'x9', 'x10', 'x11']);
  });
  it('past eight moves SW, a taken slot and danger at N to free places, never danger on N', () => {
    const r = layoutRadial([it_('a', 'W'), it_('b', 'W'), it_('c', 'SW'), it_('d', 'N', true), it_('e', 'SE', true), ...many(5)]);
    expect(where(r)).toEqual({ a: 'W', e: 'SE', d: 'NW', b: 'N', c: 'E', x0: 'S', x1: 'NE' });
    expect(r.slots.SW).toBeUndefined();
    expect(r.more.map((i) => i.label)).toEqual(['x2', 'x3', 'x4']);
  });
});

describe('second ring', () => {
  const it_ = (label: string, slot?: Slot) => ({ label, slot });
  const many = (n: number, slot?: Slot) => Array.from({ length: n }, (_, i) => it_(`x${i}`, slot));
  it('holds up to eight in FILL_ORDER, their own slots ignored', () => {
    const r = layoutSecondRing(many(8, 'N'));
    expect(SLOTS.filter((s) => r.slots[s]).length).toBe(8);
    expect(FILL_ORDER.map((s) => r.slots[s]?.label)).toEqual(many(8).map((i) => i.label));
    expect(r.more).toEqual([]);
  });
  it('past eight puts seven on it and leaves SW for the list of the rest', () => {
    const r = layoutSecondRing(many(11));
    expect(Object.keys(r.slots)).toHaveLength(7);
    expect(r.slots.SW).toBeUndefined();
    expect(r.more.map((i) => i.label)).toEqual(['x7', 'x8', 'x9', 'x10']);
  });
  it('pages: the first ring, then what More held, then a third ring (never a list)', () => {
    const items = [it_('open', 'N'), ...many(20)];
    const one = ringAt(items, 1);
    const two = ringAt(items, 2);
    const three = ringAt(items, 3);
    expect(one.slots.N?.label).toBe('open');
    expect(one.more).toHaveLength(14);
    expect(Object.values(two.slots).map((i) => i!.label)).toEqual(['x6', 'x7', 'x8', 'x9', 'x10', 'x11', 'x12']);
    expect(two.more).toHaveLength(7);
    expect(Object.values(three.slots)).toHaveLength(7);
    expect(three.more).toEqual([]);
    expect(ringCount(items)).toBe(3);
    // Every item reachable exactly once across the rings.
    const seen = [one, two, three].flatMap((r) => Object.values(r.slots)).map((i) => i!.label);
    expect(new Set(seen).size).toBe(items.length);
    expect(seen).toHaveLength(items.length);
  });
  it('goes back one ring at a time, and closes from the first', () => {
    expect(ringBack(3)).toBe(2);
    expect(ringBack(2)).toBe(1);
    expect(ringBack(1)).toBeNull();
  });
  it('a menu of fifteen fits in two rings', () => {
    expect(ringCount(many(8))).toBe(1);
    expect(ringCount(many(15))).toBe(2);
    expect(ringCount(many(16))).toBe(3);
  });
});

describe('flattenGroups', () => {
  type G = { label: string; separatorBefore?: boolean; children?: G[] };
  it('puts a group\'s items in its place for the list, after a line', () => {
    const items: G[] = [{ label: 'a' }, { label: 'g', children: [{ label: 'g1' }, { label: 'g2' }] }, { label: 'b' }];
    const flat = flattenGroups(items);
    expect(flat.map((i) => i.label)).toEqual(['a', 'g1', 'g2', 'b']);
    expect(flat[1].separatorBefore).toBe(true);
    expect(flattenGroups([{ label: 'g', children: [{ label: 'x' }] } as G])[0].separatorBefore).toBe(false);
  });
});

describe('opensAsRing', () => {
  it('is the ring for a right press or a mouse click, the list for the keyboard', () => {
    expect(opensAsRing('radial', { pressed: true, type: 'contextmenu', detail: 0 })).toBe(true);
    expect(opensAsRing('radial', { pressed: false, type: 'click', detail: 1 })).toBe(true);
    expect(opensAsRing('radial', { pressed: false, type: 'click', detail: 0 })).toBe(false);
    expect(opensAsRing('radial', { pressed: false, type: 'contextmenu', detail: 0 })).toBe(false);
    expect(opensAsRing('list', { pressed: true, type: 'contextmenu' })).toBe(false);
    expect(opensAsRing('list', { pressed: false, type: 'click', detail: 1 })).toBe(false);
  });
});

describe('placeCenter', () => {
  it('keeps the click when the ring fits', () => {
    expect(placeCenter(500, 400, 100, 1200, 800)).toEqual({ cx: 500, cy: 400 });
  });
  it('moves the centre inside near an edge', () => {
    expect(placeCenter(90, 400, 100, 1200, 800)).toEqual({ cx: 108, cy: 400 });
    expect(placeCenter(1110, 720, 100, 1200, 800)).toEqual({ cx: 1092, cy: 692 });
  });
  it('moves in however far the edge is: the module column, the taskbar', () => {
    expect(placeCenter(20, 400, 100, 1200, 800)).toEqual({ cx: 108, cy: 400 });
    expect(placeCenter(600, 790, 100, 1200, 800)).toEqual({ cx: 600, cy: 692 });
    expect(placeCenter(10, 10, 100, 1200, 800)).toEqual({ cx: 108, cy: 108 });
  });
  it('gives up past a shift asked for, or in a window too small', () => {
    expect(placeCenter(60, 400, 100, 1200, 800, 8, 40)).toBeNull();
    expect(placeCenter(100, 100, 100, 150, 800)).toBeNull();
  });
});

describe('dragSlot', () => {
  it('follows the drag from the press, wherever the ring was drawn', () => {
    expect(dragSlot({ x: 20, y: 400 }, { x: 20, y: 360 })).toBe('N');
    expect(dragSlot({ x: 20, y: 400 }, { x: 60, y: 400 })).toBe('E');
    expect(dragSlot({ x: 600, y: 790 }, { x: 570, y: 760 })).toBe('NW');
  });
  it('is nothing inside the dead zone', () => {
    expect(dragSlot({ x: 20, y: 400 }, { x: 30, y: 405 })).toBeNull();
  });
});

describe('keys', () => {
  it('maps arrows by direction, two at once for a diagonal', () => {
    expect(arrowsToSlot(['ArrowUp'])).toBe('N');
    expect(arrowsToSlot(['ArrowRight'])).toBe('E');
    expect(arrowsToSlot(['ArrowDown', 'ArrowLeft'])).toBe('SW');
    expect(arrowsToSlot(['ArrowUp', 'ArrowRight'])).toBe('NE');
    expect(arrowsToSlot(['ArrowUp', 'ArrowDown'])).toBeNull();
    expect(arrowsToSlot(['a'])).toBeNull();
  });
  it('maps 1-8 clockwise from N', () => {
    expect(digitToSlot('1')).toBe('N');
    expect(digitToSlot('3')).toBe('E');
    expect(digitToSlot('8')).toBe('NW');
    expect(digitToSlot('0')).toBeNull();
    expect(digitToSlot('9')).toBeNull();
  });
});

describe('parseMenuStyle', () => {
  it('is the list unless radial was chosen', () => {
    expect(parseMenuStyle('radial')).toBe('radial');
    expect(parseMenuStyle('list')).toBe('list');
    expect(parseMenuStyle(null)).toBe('list');
    expect(parseMenuStyle('pie')).toBe('list');
  });
});

describe('shortSubject', () => {
  it('drops bracketed tags and keeps short names whole', () => {
    expect(shortSubject('Hot Brass - Visible Casing Ejection Framework [B42.15]')).toBe('Hot Brass - Visible Casin…');
    expect(shortSubject('Project Viewpoint: Recoil & ADS (Viewpoint add-on)')).toBe('Project Viewpoint: Recoil…');
    expect(shortSubject('Bandits')).toBe('Bandits');
    expect(shortSubject('Hot Brass [B42.15]')).toBe('Hot Brass');
  });
  it('keeps a name that is only a tag', () => {
    expect(shortSubject('[B42]')).toBe('[B42]');
  });
});

describe('placeLabels', () => {
  const R = 104;
  const view = { width: 1280, height: 800 };
  const sizes = (w: number, h = 22) => Object.fromEntries(SLOTS.map((s) => [s, { w, h }])) as Record<Slot, { w: number; h: number }>;
  const dist = (cx: number, cy: number, b: LabelBox) => Math.hypot(Math.max(b.x - cx, 0, cx - (b.x + b.w)), Math.max(b.y - cy, 0, cy - (b.y + b.h)));
  const check = (cx: number, cy: number, placed: Partial<Record<Slot, LabelBox>>, v = view) => {
    const boxes = Object.values(placed) as LabelBox[];
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(4);
      expect(b.y).toBeGreaterThanOrEqual(4);
      expect(b.x + b.w).toBeLessThanOrEqual(v.width - 4 + 1e-6);
      expect(b.y + b.h).toBeLessThanOrEqual(v.height - 4 + 1e-6);
      expect(dist(cx, cy, b)).toBeGreaterThanOrEqual(R + 4 - 0.5);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(boxesOverlap(boxes[i], boxes[j])).toBe(false);
  };
  const angleOf = (cx: number, cy: number, b: LabelBox) => ((Math.atan2(b.x + b.w / 2 - cx, -(b.y + b.h / 2 - cy)) * 180) / Math.PI + 360) % 360;

  it('in open space each label sits outward from its own wedge', () => {
    const placed = placeLabels(640, 400, R, sizes(96), view);
    check(640, 400, placed);
    for (const s of SLOTS) {
      const a = angleOf(640, 400, placed[s]!);
      const want = SLOTS.indexOf(s) * 45;
      const diff = Math.min(Math.abs(a - want), 360 - Math.abs(a - want));
      expect(diff).toBeLessThan(25);
    }
    expect(placed.E!.x).toBeGreaterThan(640 + R);
    expect(placed.W!.x + placed.W!.w).toBeLessThan(640 - R);
  });
  it('wide labels in open space: none overlap, none on the ring', () => {
    check(640, 400, placeLabels(640, 400, R, sizes(128, 30), view));
  });
  it('beside the module column (left edge): turned along the ring, none off the window', () => {
    const cx = R + 12 + 8;
    check(cx, 400, placeLabels(cx, 400, R, sizes(120, 28), view));
  });
  it('the work-layouts button at the top right: every label inside the window', () => {
    const cx = view.width - (R + 20);
    const cy = R + 20;
    const placed = placeLabels(cx, cy, R, sizes(128, 30), view);
    check(cx, cy, placed);
    // E has no room to its right: it goes round the ring, on the window's side.
    expect(placed.E!.x + placed.E!.w).toBeLessThanOrEqual(view.width - 4);
  });
  it('places only the slots it was given', () => {
    const placed = placeLabels(640, 400, R, { N: { w: 80, h: 20 }, S: { w: 80, h: 20 } }, view);
    expect(Object.keys(placed).sort()).toEqual(['N', 'S']);
    expect(placed.N!.y + placed.N!.h).toBeLessThanOrEqual(400 - R);
    expect(placed.S!.y).toBeGreaterThanOrEqual(400 + R);
  });
  it('is the same every time', () => {
    expect(placeLabels(130, 130, R, sizes(110), view)).toEqual(placeLabels(130, 130, R, sizes(110), view));
  });
  it('in a window too small for all of them it still keeps each inside the window', () => {
    const v = { width: 260, height: 260 };
    const placed = placeLabels(130, 130, R, sizes(128, 30), v);
    for (const b of Object.values(placed) as LabelBox[]) {
      expect(b.x).toBeGreaterThanOrEqual(4);
      expect(b.x + b.w).toBeLessThanOrEqual(v.width - 4);
    }
  });
});

describe('fitCentre', () => {
  it('keeps a short name on one line at the largest size', () => {
    expect(fitCentre('Bandits')).toEqual({ size: 11, lines: ['Bandits'] });
  });
  it('wraps between words before getting smaller, never cutting "Move to the bar"', () => {
    const r = fitCentre('Move to the bar');
    expect(r.lines.join(' ')).toBe('Move to the bar');
    expect(r.lines.length).toBeLessThanOrEqual(2);
  });
  it('gets smaller to fit two lines', () => {
    const r = fitCentre('Project Viewpoint: Recoil and ADS');
    expect(r.lines.join(' ')).toBe('Project Viewpoint: Recoil and ADS');
    expect(r.size).toBeLessThan(11);
    expect(r.lines.length).toBe(2);
  });
  it('breaks a word too long for a line', () => {
    const r = fitCentre('Superlongmodnamewithoutanyspaces');
    expect(r.lines.join('')).toBe('Superlongmodnamewithoutanyspaces');
  });
  it('cuts with an ellipsis only when the smallest size cannot hold it', () => {
    const r = fitCentre('A very long name of a mod that goes on and on and on past any room');
    expect(r.size).toBe(8);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1].endsWith('…')).toBe(true);
  });
});

describe("the ring's centre layout", () => {
  const inside = (l: ReturnType<typeof centreLayout>, r: number) =>
    l.rows.every((row) => [row.y, row.y + row.h].every((y) => Math.hypot(row.w / 2, y) <= r + 0.01));

  it('puts the icon above the name, inside the circle, never wider than the circle at its height', () => {
    for (const text of ['Open in Mod Browser', 'Copy', 'Remove from this profile and every list', 'Supercalifragilisticexpialidocious-mod-name']) {
      const l = centreLayout(text, { radius: 43, icon: 16 });
      expect(l.rows[0].kind).toBe('icon');
      expect(l.rows[1].kind).toBe('line');
      expect(l.rows[0].y).toBeLessThan(l.rows[1].y);
      expect(inside(l, 43)).toBe(true);
      expect(l.lines.length).toBeLessThanOrEqual(2);
    }
  });

  it('keeps the whole name when it can: smaller and on two lines before any ellipsis', () => {
    const l = centreLayout('Open in Mod Browser', { radius: 43, icon: 16 });
    expect(l.lines.join(' ')).toBe('Open in Mod Browser');
    expect(l.icon).toBeGreaterThan(0);
  });

  it('a picture, a note and no icon fit too', () => {
    expect(inside(centreLayout('Hot Brass', { radius: 43, icon: 26 }), 43)).toBe(true);
    const off = centreLayout('Remove the mod', { radius: 43, icon: 16, note: 'Not available now' });
    expect(off.rows[off.rows.length - 1].kind).toBe('note');
    expect(inside(off, 43)).toBe(true);
    const plain = centreLayout('Button: Auto-sort the whole list now', { radius: 43 });
    expect(plain.icon).toBe(0);
    expect(inside(plain, 43)).toBe(true);
  });
});
