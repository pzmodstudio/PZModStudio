import { describe, expect, it } from 'vitest';
import { sliceOf } from './rowSlice';

describe('the rows drawn of a long Mod List', () => {
  it('draws the rows in view and a few around, and pads the rest to the full height', () => {
    const s = sliceOf(6400, 600, 64, 1000, [], 10);
    expect(s.start).toBe(90);
    expect(s.end).toBeLessThan(125);
    expect(s.paddingTop + (s.end - s.start) * 64 + s.paddingBottom).toBe(1000 * 64);
  });

  it('starts at the top and ends at the bottom without padding past the list', () => {
    expect(sliceOf(0, 600, 64, 1000, [], 10)).toMatchObject({ start: 0, paddingTop: 0 });
    const last = sliceOf(1e9, 600, 64, 1000, [], 10);
    expect(last.end).toBe(1000);
    expect(last.paddingBottom).toBe(0);
  });

  it('keeps a pinned row drawn however far the list is scrolled, with the rows between', () => {
    const s = sliceOf(50000, 600, 64, 1000, [2], 10);
    expect(s.start).toBe(2);
    expect(s.end).toBeGreaterThan(780);
    expect(s.paddingTop).toBe(2 * 64);
  });

  it('ignores a pin that is not in the list', () => {
    expect(sliceOf(0, 600, 64, 1000, [-1, 5000], 10)).toEqual(sliceOf(0, 600, 64, 1000, [], 10));
  });

  it('draws nothing for an empty list', () => {
    expect(sliceOf(0, 600, 64, 0, [], 10)).toEqual({ start: 0, end: 0, paddingTop: 0, paddingBottom: 0 });
  });
});
