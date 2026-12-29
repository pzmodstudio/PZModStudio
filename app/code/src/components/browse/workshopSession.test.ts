import { CACHE_TTL_MS } from '../../services/cache';
import { expect, it } from 'vitest';
import { workshopSession } from './workshopSession';

it('restores only the latest search and page with the same source and page size', () => {
  const history = workshopSession();
  const first = history.start();
  const second = history.start();
  const snapshot = {
    query: { text: 'farm', sort: 'relevance' as const, build: '42', category: '', days: 7, collections: false },
    result: { page: 2, pages: 3, items: [], total: 80 },
    viaSteam: false,
    size: 30,
  };
  second(snapshot);
  first({ ...snapshot, result: { ...snapshot.result, page: 1 } });
  expect(history.restore(false, 30)).toBe(snapshot);
  expect(history.restore(false, 60)).toBeUndefined();
  expect(history.restore(true, 30)).toBeUndefined();
});

const baseQuery = { text: 'farm', sort: 'relevance' as const, build: '42', category: '', days: 7, collections: false };
const result = { page: 1, pages: 3, items: [], total: 80 };

it('separates pages, filters, source and size and does not renew the TTL when revisiting', () => {
  const history = workshopSession();
  const snapshot = { query: baseQuery, result, viaSteam: false, size: 30 };
  history.start()(snapshot, 100);
  history.start()({ ...snapshot, result: { ...result, page: 2 } }, 300);
  expect(history.page(baseQuery, 2, false, 30, 310)?.result.page).toBe(2);
  expect(history.page({ ...baseQuery, build: '41' }, 1, false, 30, 310)).toBeUndefined();
  expect(history.page({ ...baseQuery, collections: true }, 1, false, 30, 310)).toBeUndefined();
  expect(history.page(baseQuery, 1, true, 30, 310)).toBeUndefined();
  expect(history.page(baseQuery, 1, false, 60, 310)).toBeUndefined();
  expect(history.page(baseQuery, 1, false, 30, 310)).toEqual({ result, fresh: true });
  expect(history.restore(false, 30)).toBe(snapshot);
  expect(history.page(baseQuery, 1, false, 30, 100 + CACHE_TTL_MS)).toEqual({ result, fresh: false });
});

it('evicts the least recently viewed page instead of growing through the whole catalog', () => {
  const history = workshopSession();
  for (let page = 1; page <= 13; page++) {
    history.start()({ query: baseQuery, result: { ...result, page }, viaSteam: false, size: 30 });
  }
  expect(history.page(baseQuery, 1, false, 30)).toBeUndefined();
  expect(history.page(baseQuery, 2, false, 30)?.result.page).toBe(2);
});
