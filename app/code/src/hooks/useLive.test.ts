import { afterEach, describe, expect, it, vi } from 'vitest';
import { anyOf, onWindowEvent, sameShallow, stableRead } from './useLive';

describe('anyOf', () => {
  it('reports a change of any source and stops listening to all of them', () => {
    const subs: (() => void)[][] = [[], []];
    const source = (n: number) => (l: () => void) => {
      subs[n].push(l);
      return () => void (subs[n] = subs[n].filter((x) => x !== l));
    };
    const changed = vi.fn();
    const off = anyOf(source(0), source(1))(changed);
    subs[0].forEach((l) => l());
    subs[1].forEach((l) => l());
    expect(changed).toHaveBeenCalledTimes(2);
    off();
    expect(subs[0]).toHaveLength(0);
    expect(subs[1]).toHaveLength(0);
  });
});

describe('onWindowEvent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('does nothing outside a browser', () => {
    const off = onWindowEvent('resize')(() => {});
    expect(() => off()).not.toThrow();
  });
  it('follows the window event until stopped', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const changed = vi.fn();
    const off = onWindowEvent('pzms-x')(changed);
    target.dispatchEvent(new Event('pzms-x'));
    off();
    target.dispatchEvent(new Event('pzms-x'));
    expect(changed).toHaveBeenCalledTimes(1);
  });
});

describe('sameShallow', () => {
  it('compares plain objects by their keys and arrays by their items', () => {
    expect(sameShallow({ a: 1, b: ['x', 'y'] }, { a: 1, b: ['x', 'y'] })).toBe(true);
    expect(sameShallow({ a: 1, b: ['x'] }, { a: 1, b: ['y'] })).toBe(false);
    expect(sameShallow({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameShallow('list', 'list')).toBe(true);
    expect(sameShallow({ a: { deep: 1 } }, { a: { deep: 1 } })).toBe(false);
  });
});

describe('stableRead', () => {
  it('gives back the same value while nothing changed, a new one once it did', () => {
    let n = 1;
    const read = stableRead(() => ({ n, list: [n] }));
    const first = read();
    expect(read()).toBe(first);
    n = 2;
    const second = read();
    expect(second).not.toBe(first);
    expect(second.n).toBe(2);
  });
});
