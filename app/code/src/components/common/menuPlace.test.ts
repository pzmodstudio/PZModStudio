import { describe, expect, it } from 'vitest';
import { framesFor, moveRing, pathOf, ringKeys, withOffered } from './menuPlace';

const item = (label: string, extra: Record<string, unknown> = {}) => ({ label, ...extra });
const many = (n: number, prefix = 'i') => Array.from({ length: n }, (_, k) => item(`${prefix}${k}`));

describe('framesFor: a menu brought back where it was', () => {
  it('no way kept: its first ring', () => {
    const items = many(3);
    expect(framesFor(items, null)).toEqual([{ items, level: 1 }]);
  });

  it('keeps the ring behind More', () => {
    const items = many(12);
    expect(framesFor(items, [{ level: 2 }])[0].level).toBe(2);
  });

  it('finds a group again by its name in the menu built anew', () => {
    const items = [item('Look…'), item('Order…', { children: many(3, 'o') })];
    const frames = framesFor(items, [{ level: 1 }, { title: 'Order…', level: 1 }]);
    expect(frames).toHaveLength(2);
    expect(frames[1]).toMatchObject({ title: 'Order…', level: 1 });
    expect(frames[1].items.map((i) => i.label)).toEqual(['o0', 'o1', 'o2']);
  });

  it('a group gone ends the way there; a level past the rings is the last ring', () => {
    const items = [item('Look…'), ...many(3)];
    expect(framesFor(items, [{ level: 1 }, { title: 'Order…', level: 1 }])).toHaveLength(1);
    expect(framesFor(many(3), [{ level: 3 }])[0].level).toBe(1);
  });

  it('pathOf keeps the way framesFor follows', () => {
    const items = [item('Order…', { children: many(12, 'o') })];
    const path = [{ level: 1 }, { title: 'Order…', level: 2 }];
    expect(pathOf(framesFor(items, path))).toEqual(path);
  });
});

describe('withOffered: a thing\'s own items, then the place\'s', () => {
  it('nothing offered: the place\'s menu as it is', () => {
    const rest = [item('Look…', { slot: 'N' })];
    expect(withOffered([], rest)).toBe(rest);
  });

  it('the thing first; the place after a line, without its directions or repeats', () => {
    const offered = [item('Open in a window', { slot: 'NE' }), item('Pin to the bar', { slot: 'W' })];
    const rest = [item('Look…', { slot: 'N' }), item('Minimise', { slot: 'S' }), item('Pin to the bar', { slot: 'W' })];
    const out = withOffered(offered, rest);
    expect(out.map((i) => i.label)).toEqual(['Open in a window', 'Pin to the bar', 'Look…', 'Minimise']);
    expect(out[2]).toEqual({ label: 'Look…', separatorBefore: true });
    expect(out[3]).not.toHaveProperty('slot');
  });
});

describe('changing ring', () => {
  type F = { items: { label: string }[]; level: number; title?: string };
  const items = Array.from({ length: 12 }, (_, i) => ({ label: `i${i}` }));
  const start = { stack: [{ items, level: 1 }] as F[], hover: 'SW' as const, pressed: 'SW' as const, dir: 'in' as const };

  it('after More…, Back or a group nothing stays lit or pressed', () => {
    const more = moveRing<F>(start, { more: true })!;
    expect(more).toMatchObject({ hover: null, pressed: null, dir: 'deeper' });
    expect(more.stack[0].level).toBe(2);
    const back = moveRing<F>({ ...more, hover: 'N', pressed: 'N' }, { back: true })!;
    expect(back).toMatchObject({ hover: null, pressed: null, dir: 'back' });
    expect(back.stack[0].level).toBe(1);
    const group = moveRing<F>(start, { into: { items: [{ label: 'a' }, { label: 'b' }], title: 'Order…' } })!;
    expect(group).toMatchObject({ hover: null, pressed: null });
    expect(group.stack).toHaveLength(2);
    expect(moveRing<F>(group, { back: true })!.stack).toHaveLength(1);
    expect(moveRing<F>(start, { back: true })).toBeNull();
  });

  it("each ring's two groups of elements have their own keys, new on every change", () => {
    const steps = [pathOf(start.stack)];
    let s = moveRing<F>(start, { more: true })!;
    steps.push(pathOf(s.stack));
    s = moveRing<F>(s, { into: { items: [{ label: 'a' }], title: 'Order…' } })!;
    steps.push(pathOf(s.stack));
    s = moveRing<F>(s, { back: true })!;
    steps.push(pathOf(s.stack));
    const keys = steps.map(ringKeys);
    for (const k of keys) expect(k.ring).not.toBe(k.labels);
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i].ring).not.toBe(keys[i - 1].ring);
      expect(keys[i].labels).not.toBe(keys[i - 1].labels);
    }
  });
});
