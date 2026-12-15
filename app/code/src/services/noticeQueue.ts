export type StripKind = 'notice' | 'news' | 'tip';

export interface StripItem {
  id: string;
  kind: StripKind;
  text: string;
  url?: string;
  at: number;
}

export interface StripState {
  items: StripItem[];
  index: number;
}

export interface StripPrefs {
  tips: boolean;
  ticker: boolean;
}

export const STRIP_MAX_NOTICES = 20;
export const TICKER_MS = 12000;
export const EMPTY_STRIP: StripState = { items: [], index: 0 };
export const DEFAULT_PREFS: StripPrefs = { tips: true, ticker: true };

const ORDER: StripKind[] = ['notice', 'news', 'tip'];
const sorted = (items: StripItem[]) => ORDER.flatMap((k) => items.filter((i) => i.kind === k));

const keepCurrent = (prev: StripState, items: StripItem[], fallback = 0): StripState => {
  const id = prev.items[prev.index]?.id;
  const at = id ? items.findIndex((i) => i.id === id) : -1;
  return { items, index: at >= 0 ? at : Math.min(fallback, Math.max(0, items.length - 1)) };
};

export const pushNotice = (state: StripState, text: string, at: number): StripState => {
  const clean = text.trim();
  if (!clean) return state;
  const others = state.items.filter((i) => !(i.kind === 'notice' && i.text === clean));
  const notices = [{ id: `notice:${at}:${clean.length}`, kind: 'notice' as const, text: clean, at }, ...others.filter((i) => i.kind === 'notice')].slice(0, STRIP_MAX_NOTICES);
  return { items: sorted([...notices, ...others.filter((i) => i.kind !== 'notice')]), index: 0 };
};

export const withSource = (state: StripState, kind: Exclude<StripKind, 'notice'>, items: StripItem[], dismissed: ReadonlySet<string>): StripState => {
  const fresh = items.filter((i) => i.kind === kind && !dismissed.has(i.id));
  return keepCurrent(state, sorted([...state.items.filter((i) => i.kind !== kind), ...fresh]));
};

export const dismissItem = (state: StripState, id: string): StripState => {
  const at = state.items.findIndex((i) => i.id === id);
  if (at < 0) return state;
  const items = state.items.filter((i) => i.id !== id);
  return { items, index: items.length ? Math.min(at, items.length - 1) : 0 };
};

export const stepStrip = (state: StripState, dir: -1 | 1): StripState => {
  const n = state.items.length;
  return n ? { ...state, index: (state.index + dir + n) % n } : state;
};

export const currentItem = (state: StripState): StripItem | null => state.items[state.index] ?? null;

export const NOTICE_HOLD_MS = 15000;

export const tickerNext = (state: StripState, now: number, hold = NOTICE_HOLD_MS): StripState => {
  const cur = currentItem(state);
  return cur?.kind === 'notice' && now - cur.at < hold ? state : stepStrip(state, 1);
};

export const settleNotice = (state: StripState, id: string): StripState | null => {
  if (currentItem(state)?.id !== id) return state;
  const at = state.items.findIndex((i) => i.kind !== 'notice');
  return at < 0 ? null : { ...state, index: at };
};

export const parseDismissed = (raw: string | null): Set<string> => {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-500) : []);
  } catch {
    return new Set();
  }
};

export const parsePrefs = (raw: string | null): StripPrefs => {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<StripPrefs>) : {};
    return { tips: v.tips !== false, ticker: v.ticker !== false };
  } catch {
    return { ...DEFAULT_PREFS };
  }
};
