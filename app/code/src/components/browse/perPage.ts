import type { WorkshopSearchResult } from '../../types';

/**
 * Explore's page size. Steam's browse page serves 9, 18 or 30 a page (its own choices; more is
 * cut to 30), so 60 and 90 are two or three of its pages, fetched one after another.
 */
export const PER_PAGE_OPTIONS = [9, 18, 30, 60, 90] as const;
export const STEAM_PAGE_MAX = 30;
export const DEFAULT_PER_PAGE = 30;
export const PER_PAGE_KEY = 'pz_workshop_per_page';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const loadPerPage = (store: Store | null = typeof localStorage === 'undefined' ? null : localStorage): number => {
  const n = Number(store?.getItem(PER_PAGE_KEY));
  return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT_PER_PAGE;
};

export const savePerPage = (n: number, store: Store | null = typeof localStorage === 'undefined' ? null : localStorage) => {
  if ((PER_PAGE_OPTIONS as readonly number[]).includes(n)) store?.setItem(PER_PAGE_KEY, String(n));
};

/** The Steam pages behind one page of Explore: one, or 2-3 of 30 for the bigger sizes. */
export const steamPagesFor = (perPage: number, page: number): { page: number; perPage: number }[] => {
  if (perPage <= STEAM_PAGE_MAX) return [{ page, perPage }];
  const k = Math.ceil(perPage / STEAM_PAGE_MAX);
  return Array.from({ length: k }, (_, i) => ({ page: (page - 1) * k + i + 1, perPage: STEAM_PAGE_MAX }));
};

/** Steam's pages as one: their items in order, the page count in this size (Steam lists 1000 pages at most). */
export const joinPages = (parts: WorkshopSearchResult[], perPage: number, page: number): WorkshopSearchResult => {
  const total = parts[0]?.total ?? 0;
  const steamPages = parts[0]?.pages ?? 1;
  const k = Math.max(1, Math.ceil(perPage / STEAM_PAGE_MAX));
  const pages = parts.length <= 1 && perPage <= STEAM_PAGE_MAX ? steamPages : Math.max(1, Math.min(Math.ceil(total / perPage), Math.ceil(steamPages / k)));
  return { total, page, pages, items: parts.flatMap((p) => p.items) };
};

/**
 * One page of Explore: Steam's pages one by one (never at once: Steam's edge blocks bursts), the
 * empty end of a short last page left unasked.
 */
export const searchPaged = async (
  fetchPage: (page: number, perPage: number) => Promise<WorkshopSearchResult>,
  perPage: number,
  page: number,
  current: () => boolean = () => true
): Promise<WorkshopSearchResult> => {
  const parts: WorkshopSearchResult[] = [];
  for (const step of steamPagesFor(perPage, page)) {
    if (!current() || (parts.length > 0 && step.page > parts[0].pages)) break;
    parts.push(await fetchPage(step.page, step.perPage));
    if (parts[parts.length - 1].items.length < step.perPage) break;
  }
  return joinPages(parts, perPage, page);
};
