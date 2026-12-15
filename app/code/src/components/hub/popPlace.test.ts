import { describe, expect, it } from 'vitest';
import { placePop } from './popPlace';

const view = { width: 1000, height: 700 };

describe('card look panel place', () => {
  it('opens under the card top, by its right edge', () => {
    expect(placePop({ left: 500, top: 100, right: 800 }, { width: 280, height: 300 }, view)).toEqual({ left: 512, top: 136, maxHeight: 560 });
  });
  it('stays inside the window at the bottom and the left', () => {
    expect(placePop({ left: 0, top: 600, right: 200 }, { width: 280, height: 400 }, view)).toEqual({ left: 8, top: 292, maxHeight: 560 });
  });
  it('a long panel is capped and lifted to end inside the window', () => {
    expect(placePop({ left: 0, top: 300, right: 900 }, { width: 280, height: 2000 }, view)).toEqual({ left: 612, top: 132, maxHeight: 560 });
  });
});
