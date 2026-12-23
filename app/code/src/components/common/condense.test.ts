import { describe, expect, it } from 'vitest';
import { countsLine, foldAt, splitShown } from './condense';

describe('foldAt / splitShown (+N more)', () => {
  it('shows everything when hiding would save one line or none', () => {
    expect(foldAt(6, 6)).toBe(6);
    expect(foldAt(7, 6)).toBe(7);
    expect(foldAt(8, 6)).toBe(6);
    expect(foldAt(0, 6)).toBe(0);
  });
  it('splits the shown part from the hidden count', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    expect(splitShown(names, 4)).toEqual({ shown: ['a', 'b', 'c', 'd'], hidden: 5 });
    expect(splitShown(names, 4, true)).toEqual({ shown: names, hidden: 0 });
    expect(splitShown(['a', 'b'], 4)).toEqual({ shown: ['a', 'b'], hidden: 0 });
  });
  it('keeps every item reachable: shown + hidden = all', () => {
    for (let n = 0; n < 30; n++) {
      const items = Array.from({ length: n }, (_, i) => i);
      const { shown, hidden } = splitShown(items, 6);
      expect(shown.length + hidden).toBe(n);
      expect(hidden === 0 || hidden >= 2).toBe(true);
    }
  });
});

describe('countsLine', () => {
  it('lists only the non-zero counts, in order', () => {
    expect(countsLine([{ label: 'Act', count: 2 }, { label: 'Worth doing', count: 0 }, { label: 'Good to know', count: 1 }])).toBe('Act: 2 · Good to know: 1');
    expect(countsLine([{ label: 'Act', count: 0 }])).toBe('');
  });
});
