import { describe, expect, it } from 'vitest';
import { EMPTY_STRIP, STRIP_MAX_NOTICES, StripItem, currentItem, dismissItem, settleNotice, parseDismissed, parsePrefs, pushNotice, stepStrip, tickerNext, withSource } from './noticeQueue';

const tip = (n: number): StripItem => ({ id: `tip:${n}`, kind: 'tip', text: `tip ${n}`, at: 0 });
const news = (n: number): StripItem => ({ id: `news:${n}`, kind: 'news', text: `news ${n}`, at: 0 });

describe('noticeQueue', () => {
  it('shows a new notice at once, before news and tips', () => {
    let s = withSource(EMPTY_STRIP, 'tip', [tip(1), tip(2)], new Set());
    s = withSource(s, 'news', [news(1)], new Set());
    s = stepStrip(s, 1);
    s = pushNotice(s, 'Saved', 5);
    expect(currentItem(s)?.text).toBe('Saved');
    expect(s.items.map((i) => i.kind)).toEqual(['notice', 'news', 'tip', 'tip']);
  });

  it('keeps one copy of the same notice and caps how many it keeps', () => {
    let s = pushNotice(EMPTY_STRIP, 'A', 1);
    s = pushNotice(s, 'A', 2);
    expect(s.items).toHaveLength(1);
    for (let n = 0; n < STRIP_MAX_NOTICES + 5; n++) s = pushNotice(s, `n${n}`, n + 10);
    expect(s.items).toHaveLength(STRIP_MAX_NOTICES);
    expect(pushNotice(s, '   ', 99)).toBe(s);
  });

  it('leaves dismissed news and tips out and keeps the item in view', () => {
    let s = withSource(EMPTY_STRIP, 'tip', [tip(1), tip(2), tip(3)], new Set(['tip:2']));
    expect(s.items.map((i) => i.id)).toEqual(['tip:1', 'tip:3']);
    s = stepStrip(s, 1);
    s = withSource(s, 'news', [news(1)], new Set());
    expect(currentItem(s)?.id).toBe('tip:3');
  });

  it('steps round both ways', () => {
    const s = withSource(EMPTY_STRIP, 'tip', [tip(1), tip(2)], new Set());
    expect(currentItem(stepStrip(s, -1))?.id).toBe('tip:2');
    expect(currentItem(stepStrip(stepStrip(s, 1), 1))?.id).toBe('tip:1');
    expect(stepStrip(EMPTY_STRIP, 1)).toBe(EMPTY_STRIP);
  });

  it('dismissing moves to the next one, or to nothing', () => {
    let s = withSource(EMPTY_STRIP, 'tip', [tip(1), tip(2)], new Set());
    s = dismissItem(s, 'tip:1');
    expect(currentItem(s)?.id).toBe('tip:2');
    s = dismissItem(s, 'tip:2');
    expect(currentItem(s)).toBeNull();
  });

  it('the ticker holds a fresh notice, then moves on', () => {
    let s = withSource(EMPTY_STRIP, 'tip', [tip(1), tip(2)], new Set());
    expect(currentItem(tickerNext(s, 0))?.id).toBe('tip:2');
    s = pushNotice(s, 'Done', 1000);
    expect(currentItem(tickerNext(s, 2000, 15000))?.text).toBe('Done');
    expect(currentItem(tickerNext(s, 17000, 15000))?.id).toBe('tip:1');
  });

  it('a notice settles back to the news and tips, or the strip rests', () => {
    let s = withSource(EMPTY_STRIP, 'tip', [tip(1)], new Set());
    s = pushNotice(s, 'Done', 1);
    expect(currentItem(settleNotice(s, s.items[0].id)!)?.id).toBe('tip:1');
    expect(settleNotice(pushNotice(EMPTY_STRIP, 'Only', 1), 'other')).toEqual(pushNotice(EMPTY_STRIP, 'Only', 1));
    const only = pushNotice(EMPTY_STRIP, 'Only', 1);
    expect(settleNotice(only, only.items[0].id)).toBeNull();
  });

  it('reads kept values safely', () => {
    expect([...parseDismissed('["a",1,"b"]')]).toEqual(['a', 'b']);
    expect(parseDismissed('{oops').size).toBe(0);
    expect(parsePrefs(null)).toEqual({ tips: true, ticker: true });
    expect(parsePrefs('{"ticker":false}')).toEqual({ tips: true, ticker: false });
    expect(parsePrefs('nope')).toEqual({ tips: true, ticker: true });
  });
});
