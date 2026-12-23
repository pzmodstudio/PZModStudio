import { describe, expect, it } from 'vitest';
import { WIKI_HISTORY_MAX, canBack, canForward, currentStop, goBack, goForward, pushStop, startHistory } from './wikiHistory';

describe('wiki history', () => {
  it('starts on one page with nothing to go back or forward to', () => {
    const h = startHistory('hub');
    expect(currentStop(h)).toEqual({ page: 'hub', scrollTop: 0 });
    expect(canBack(h)).toBe(false);
    expect(canForward(h)).toBe(false);
    expect(goBack(h, 0)).toBeNull();
    expect(goForward(h, 0)).toBeNull();
  });

  it('pushes a page and keeps where the last one was scrolled to', () => {
    const h = pushStop(startHistory('hub'), 'settings', undefined, 340);
    expect(h.stack.map((s) => s.page)).toEqual(['hub', 'settings']);
    expect(h.stack[0].scrollTop).toBe(340);
    expect(h.index).toBe(1);
    expect(canBack(h)).toBe(true);
  });

  it('goes back to the page and the scroll it was left at, and forward again', () => {
    let h = pushStop(startHistory('hub'), 'settings', undefined, 340);
    const back = goBack(h, 120)!;
    expect(back.stop).toEqual({ page: 'hub', scrollTop: 340 });
    h = back.history;
    expect(h.stack[1].scrollTop).toBe(120);
    const fwd = goForward(h, 340)!;
    expect(fwd.stop).toEqual({ page: 'settings', scrollTop: 120 });
    expect(fwd.history.index).toBe(1);
  });

  it('drops the forward pages when a new one is pushed after going back', () => {
    let h = pushStop(pushStop(startHistory('a'), 'b', undefined, 0), 'c', undefined, 0);
    h = goBack(goBack(h, 0)!.history, 0)!.history;
    expect(h.index).toBe(0);
    h = pushStop(h, 'd', undefined, 10);
    expect(h.stack.map((s) => s.page)).toEqual(['a', 'd']);
    expect(canForward(h)).toBe(false);
  });

  it('does not add the page it is already on, but keeps its scroll', () => {
    const h = pushStop(startHistory('a'), 'a', undefined, 77);
    expect(h.stack).toHaveLength(1);
    expect(h.stack[0].scrollTop).toBe(77);
  });

  it('counts a different section of the same page as another stop', () => {
    const h = pushStop(startHistory('a'), 'a', 2, 0);
    expect(h.stack).toHaveLength(2);
    expect(currentStop(h).section).toBe(2);
  });

  it('keeps at most the limit, the newest', () => {
    let h = startHistory('p0');
    for (let i = 1; i < WIKI_HISTORY_MAX + 10; i++) h = pushStop(h, `p${i}`, undefined, 0);
    expect(h.stack).toHaveLength(WIKI_HISTORY_MAX);
    expect(currentStop(h).page).toBe(`p${WIKI_HISTORY_MAX + 9}`);
    expect(h.index).toBe(WIKI_HISTORY_MAX - 1);
  });
});
