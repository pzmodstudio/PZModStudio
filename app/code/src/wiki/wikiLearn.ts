import { fold } from '../utils/searchFold';

export interface WikiLearn {
  misses: Record<string, number>;
  helped: Record<string, number>;
  shown: Record<string, number>;
  learned: Record<string, string>;
  lastMiss?: { q: string; at: number };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export const LEARN_KEY = 'pz_wiki_learn';
const CAP = 200;
const LEARN_WINDOW_MS = 120_000;

const storeOf = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const empty = (): WikiLearn => ({ misses: {}, helped: {}, shown: {}, learned: {} });

export const readLearn = (store: Store | null = storeOf()): WikiLearn => {
  try {
    const raw = JSON.parse(store?.getItem(LEARN_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty();
    const data = { ...empty(), ...raw };
    for (const k of ['learned', 'helped', 'misses', 'shown']) {
      if (!data[k] || typeof data[k] !== 'object' || Array.isArray(data[k])) data[k] = {};
    }
    return data;
  } catch {
    return empty();
  }
};

export const learnedTarget = (learn: WikiLearn | undefined, query: string): string | undefined => {
  const key = fold(query);
  if (!learn?.learned || !key) return;
  const direct = learn.learned[key];
  if (typeof direct === 'string') return direct;
  return Object.entries(learn.learned).find(([q, id]) => typeof id === 'string' && fold(q) === key)?.[1];
};

export type Alias = { query: string; target: string };

export function localAliases(data: WikiLearn): Alias[] {
  const keys = new Set(Object.keys(data.learned).map(fold));
  return Array.from(keys).flatMap(query => {
    const target = learnedTarget(data, query);
    return target ? [{ query, target }] : [];
  });
}

export function reviseAlias(query: string, expected: string | undefined, next: string | undefined, store: Store | null = storeOf()): boolean {
  const key = fold(query);
  if (!store || !key || expected === next || Object.prototype.hasOwnProperty.call(Object.prototype, key)) return false;
  try {
    const raw = store.getItem(LEARN_KEY);
    if (raw !== null) {
      const value = JSON.parse(raw);
      if (!value?.learned || typeof value.learned !== 'object' || Array.isArray(value.learned)) return false;
    }
    const data = readLearn(store);
    if (learnedTarget(data, key) !== expected) return false;
    const entries = Object.entries(data.learned).filter(([q]) => fold(q) !== key);
    if (next && entries.length >= CAP) return false;
    if (next) entries.push([key, next]);
    data.learned = Object.fromEntries(entries);
    if (data.lastMiss && fold(data.lastMiss.q) === key) delete data.lastMiss;
    const updated = JSON.stringify(data);
    if (store.getItem(LEARN_KEY) !== raw) return false;
    store.setItem(LEARN_KEY, updated);
    return store.getItem(LEARN_KEY) === updated;
  } catch {
    return false;
  }
}

const trim = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, CAP));

const write = (l: WikiLearn, store: Store | null) => {
  try {
    store?.setItem(LEARN_KEY, JSON.stringify({ ...l, learned: Object.fromEntries(Object.entries(l.learned).slice(-CAP)), misses: trim(l.misses), shown: trim(l.shown) }));
  } catch {
    return;
  }
};

const update = (fn: (l: WikiLearn) => void, store: Store | null = storeOf()): WikiLearn => {
  const l = readLearn(store);
  fn(l);
  write(l, store);
  return l;
};

export const learnSearch = (q: string, found: number, now = Date.now(), store?: Store | null) =>
  update((l) => {
    const key = fold(q);
    if (!key || /[\\/@:]|\d{6,}|\d+\.\d+\.\d+\.\d+/.test(q) || key.length > 100 || found > 0 || Object.prototype.hasOwnProperty.call(Object.prototype, key)) return;
    l.misses[key] = (l.misses[key] ?? 0) + 1;
    l.lastMiss = { q: key, at: now };
  }, store);

const remember = (l: WikiLearn, page: string, now: number) => {
  if (l.lastMiss && now >= l.lastMiss.at && now - l.lastMiss.at < LEARN_WINDOW_MS) l.learned[l.lastMiss.q] = page;
  delete l.lastMiss;
};

export const learnOpen = (page: string, now = Date.now(), store?: Store | null) =>
  update(l => remember(l, page, now), store);

export const learnHelped = (page: string, yes: boolean, store?: Store | null) =>
  update((l) => {
    l.helped[page] = Math.max(-5, Math.min(10, (l.helped[page] ?? 0) + (yes ? 1 : -1)));
  }, store);

export const learnShown = (action: string, store?: Store | null) =>
  update((l) => {
    if (action.startsWith('spot.settings.')) remember(l, 'setting:' + action.slice(5), Date.now());
    l.shown[action] = (l.shown[action] ?? 0) + 1;
  }, store);
