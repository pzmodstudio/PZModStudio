import { CACHE_TTL_MS } from '../../services/cache';
import type { WorkshopSearchResult, WorkshopSort } from '../../types';

export type WorkshopQuery = { text: string; sort: WorkshopSort; build: string; category: string; days: number; collections: boolean };
type Snapshot = { query: WorkshopQuery; result: WorkshopSearchResult; viaSteam: boolean; size: number };

const pageKey = (q: WorkshopQuery, page: number, viaSteam: boolean, size: number) =>
  JSON.stringify([q.text, q.sort, q.build, q.category, q.days, q.collections, page, viaSteam, size]);

export function workshopSession() {
  const pages = new Map<string, { snapshot: Snapshot; until: number }>();
  let version = 0;
  return {
    start() {
      const ticket = ++version;
      return (snapshot: Snapshot, now = Date.now()) => {
        if (ticket !== version) return;
        const key = pageKey(snapshot.query, snapshot.result.page, snapshot.viaSteam, snapshot.size);
        pages.delete(key);
        pages.set(key, { snapshot, until: now + CACHE_TTL_MS });
        const oldest = pages.keys().next();
        if (pages.size > 12 && !oldest.done) pages.delete(oldest.value);
      };
    },
    page(q: WorkshopQuery, p: number, viaSteam: boolean, size: number, now = Date.now()) {
      const key = pageKey(q, p, viaSteam, size);
      const match = pages.get(key);
      if (!match) return;
      pages.delete(key);
      pages.set(key, match);
      return { result: match.snapshot.result, fresh: now < match.until };
    },
    restore(viaSteam: boolean, size: number) {
      return [...pages.values()].reverse().find(({ snapshot }) => snapshot.viaSteam === viaSteam && snapshot.size === size)?.snapshot;
    },
  };
}

export const workshop = workshopSession();
