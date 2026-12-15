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
    return raw && typeof raw === 'object' ? { ...empty(), ...raw } : empty();
  } catch {
    return empty();
  }
};

const trim = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, CAP));

const write = (l: WikiLearn, store: Store | null) => {
  try {
    store?.setItem(LEARN_KEY, JSON.stringify({ ...l, misses: trim(l.misses), shown: trim(l.shown) }));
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
    const key = q.trim().toLowerCase();
    if (!key || found > 0) return;
    l.misses[key] = (l.misses[key] ?? 0) + 1;
    l.lastMiss = { q: key, at: now };
  }, store);

export const learnOpen = (page: string, now = Date.now(), store?: Store | null) =>
  update((l) => {
    if (l.lastMiss && now - l.lastMiss.at < LEARN_WINDOW_MS) l.learned[l.lastMiss.q] = page;
    delete l.lastMiss;
  }, store);

export const learnHelped = (page: string, yes: boolean, store?: Store | null) =>
  update((l) => {
    l.helped[page] = Math.max(-5, Math.min(10, (l.helped[page] ?? 0) + (yes ? 1 : -1)));
  }, store);

export const learnShown = (action: string, store?: Store | null) =>
  update((l) => {
    l.shown[action] = (l.shown[action] ?? 0) + 1;
  }, store);
