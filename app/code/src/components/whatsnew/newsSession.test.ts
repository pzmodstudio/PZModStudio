import { expect, it, vi } from 'vitest';
import { newsSession } from './newsSession';

const data = { since: null, last_played: null, items: [] };

it('rechecks local data on mount and keeps the last successful view while returning', async () => {
  const view = newsSession();
  const read = vi.fn(async (_network: boolean) => data);
  await view.read('first', 'local', read);
  await view.read('first', 'read', read);
  expect(view.peek('first')).toBe(data);
  expect(view.peek('other')).toBeNull();
  await view.read('first', 'local', read);
  expect(read.mock.calls).toEqual([[false], [true], [false]]);
  await view.read('first', 'local', async () => null);
  expect(view.peek('first')).toBe(data);
});

it('shares an in-flight manual request and looks up pictures and author links once per update', async () => {
  const view = newsSession();
  const read = vi.fn(async () => data);
  await Promise.all([view.read('one', 'read', read), view.read('one', 'local', read)]);
  expect(read).toHaveBeenCalledTimes(1);
  const fetch = vi.fn(async (_ids: string[]) => []);
  await view.details('12:3,13:4', fetch);
  await view.details('12:3,13:4', fetch);
  await view.details('12:4,13:4', fetch);
  expect(fetch.mock.calls).toEqual([[['12', '13']], [['12', '13']]]);
});

it('keeps the three periods separate, ignoring late local reads without dropping another period', async () => {
  const view = newsSession();
  const last = { ...data, since: 2 };
  const week = { ...data, since: 3 };
  const month = { ...data, since: 4 };
  await Promise.all([
    view.read('last', 'local', async () => data),
    view.read('last', 'read', async () => last),
    view.read('week', 'local', async () => week),
    view.read('month', 'local', async () => month),
  ]);
  expect(view.peek('last')).toBe(last);
  expect(view.peek('week')).toBe(week);
  expect(view.peek('month')).toBe(month);
  await view.read('other', 'local', async () => data);
  expect(view.peek('last')).toBeNull();
});
