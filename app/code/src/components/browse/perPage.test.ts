import { describe, expect, it } from 'vitest';
import { DEFAULT_PER_PAGE, PER_PAGE_KEY, joinPages, loadPerPage, savePerPage, searchPaged, steamPagesFor } from './perPage';
import type { WorkshopItem, WorkshopSearchResult } from '../../types';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const item = (id: number) => ({ workshop_id: String(id) }) as WorkshopItem;
const steam = (total: number) => (page: number, perPage: number): Promise<WorkshopSearchResult> => {
  const from = (page - 1) * perPage;
  const ids = Array.from({ length: Math.max(0, Math.min(perPage, total - from)) }, (_, i) => item(from + i + 1));
  return Promise.resolve({ total, page, pages: Math.max(1, Math.ceil(total / perPage)), items: ids });
};

describe('page size, remembered', () => {
  it('starts at 30 and keeps what was picked', () => {
    const s = memory();
    expect(loadPerPage(s)).toBe(DEFAULT_PER_PAGE);
    savePerPage(60, s);
    expect(s.m.get(PER_PAGE_KEY)).toBe('60');
    expect(loadPerPage(s)).toBe(60);
  });
  it('ignores a size it does not offer', () => {
    const s = memory();
    savePerPage(500, s);
    expect(loadPerPage(s)).toBe(30);
    s.setItem(PER_PAGE_KEY, 'abc');
    expect(loadPerPage(s)).toBe(30);
  });
});

describe('bigger pages from Steam pages of 30', () => {
  it('maps page 2 of 60 to Steam pages 3 and 4', () => {
    expect(steamPagesFor(60, 2)).toEqual([{ page: 3, perPage: 30 }, { page: 4, perPage: 30 }]);
    expect(steamPagesFor(18, 5)).toEqual([{ page: 5, perPage: 18 }]);
  });
  it('joins them in order and counts pages in the new size', async () => {
    const calls: number[] = [];
    const fetch = (p: number, n: number) => {
      calls.push(p);
      return steam(200)(p, n);
    };
    const r = await searchPaged(fetch, 90, 1);
    expect(calls).toEqual([1, 2, 3]);
    expect(r.items.map((i) => i.workshop_id)[0]).toBe('1');
    expect(r.items).toHaveLength(90);
    expect(r.pages).toBe(3);
  });
  it('stops at a short last page instead of asking for empty ones', async () => {
    const calls: number[] = [];
    const r = await searchPaged((p, n) => {
      calls.push(p);
      return steam(40)(p, n);
    }, 90, 1);
    expect(calls).toEqual([1, 2]);
    expect(r.items).toHaveLength(40);
    expect(r.pages).toBe(1);
  });
  it('keeps Steam’s own page count for its own sizes', () => {
    expect(joinPages([{ total: 5000, page: 2, pages: 278, items: [] }], 18, 2).pages).toBe(278);
  });
});

it('stops requesting additional pages when the user changes the search', async () => {
  const calls: number[] = [];
  await searchPaged((p, n) => {
    calls.push(p);
    return steam(200)(p, n);
  }, 90, 1, () => calls.length === 0);
  expect(calls).toEqual([1]);
});
