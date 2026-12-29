import { fold } from './searchFold';
import { matchTopics, synonymsOf } from './doctorDictionary';
import { learnedTarget, type WikiLearn } from '../wiki/wikiLearn';
/** Quick search (Ctrl+F): the index, the matching and the ranking. Pure, so it is tested. */

import { hanContains, meaningful } from './searchWords';

export const QS_KINDS = ['action', 'module', 'setting', 'mod', 'profile', 'save', 'server', 'join', 'list', 'collection', 'help'] as const;
export type QsKind = (typeof QS_KINDS)[number];

export interface QsEntry<T = unknown> {
  /** Unique across the index: `<kind>:<id>`. */
  key: string;
  kind: QsKind;
  label: string;
  /** A second line: id, author, the tab it is in. */
  sub?: string;
  /** Matched too, a little below the label: ids, Workshop id, author, keywords. */
  terms?: string[];
  /** On or off in the active profile (mods). */
  on?: boolean;
  target: T;
}

export interface QsItem<T = unknown> extends QsEntry<T> {
  n: string;
  words: string[];
  tn: string[];
  twords: string[];
}

export interface QsHit<T = unknown> {
  item: QsItem<T>;
  score: number;
}

export interface QsGroup<T = unknown> {
  kind: QsKind | 'recent' | 'suggested';
  hits: QsHit<T>[];
}

/** Lower case, accents gone, punctuation as spaces: "Configuración" and "configuracion" meet. */
export { fold } from './searchFold';

const wordsOf = (s: string): string[] => (s ? s.split(' ') : []);

export const indexEntry = <T>(e: QsEntry<T>): QsItem<T> => {
  const n = fold(e.label);
  const tn = (e.terms ?? []).map(fold).filter(Boolean);
  return { ...e, n, words: wordsOf(n), tn, twords: tn.flatMap(wordsOf) };
};

export const buildIndex = <T>(entries: QsEntry<T>[]): QsItem<T>[] => entries.map(indexEntry);

/** Optimal string alignment distance, given up past `max`. */
export const editDistance = (a: string, b: string, max = 2): number => {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2: number[] = new Array(b.length + 1).fill(0);
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
};

const typoLimit = (len: number) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

/** How well one typed word fits one word of the text: 0 when it does not. */
const wordScore = (tok: string, w: string): number => {
  if (w === tok) return 100;
  if (w.startsWith(tok)) return 90 - Math.min(20, w.length - tok.length);
  if (tok.length >= 2 && w.includes(tok)) return 60;
  const lim = typoLimit(tok.length);
  if (!lim || w.length < tok.length - lim) return 0;
  // a typo in a word being typed: compared with the start of the word as long as the typed part
  const d = Math.min(editDistance(tok, w.slice(0, tok.length), lim), editDistance(tok, w, lim));
  return d <= lim ? 50 - d * 10 : 0;
};

/** Initials ("ml" -> "mod list") or letters in order close together in one word ("mdlst" -> "modlist"). */
const loose = (tok: string, words: string[]): boolean => {
  if (tok.length < 2) return false;
  if (words.map((w) => w[0]).join('').startsWith(tok)) return true;
  if (tok.length < 3) return false;
  for (const w of words) {
    let i = 0;
    let from = -1;
    for (let j = 0; j < w.length && i < tok.length; j++) {
      if (w[j] !== tok[i]) continue;
      if (i === 0) from = j;
      i++;
      if (i === tok.length && j - from < tok.length + 3) return true;
    }
  }
  return false;
};

const bestWord = (tok: string, words: string[]): number => {
  let best = 0;
  for (const w of words) {
    const s = wordScore(tok, w);
    if (s > best) best = s;
    if (best >= 100) break;
  }
  return best;
};

/** The score of an item for a folded query; 0 = no match. */
export const scoreItem = (item: QsItem, q: string, toks: string[]): number => {
  if (!q) return 0;
  const shortness = Math.max(0, 20 - item.n.length / 4);
  if (item.n === q) return 1000 + shortness;
  if (item.tn.includes(q)) return 950;
  if (item.n.startsWith(q)) return 900 + shortness;
  if (item.n.includes(' ' + q)) return 820 + shortness;
  if (item.tn.some((t) => t.startsWith(q))) return 780;
  if (q.length >= 2 && item.n.includes(q)) return 700 + shortness;
  if (q.length >= 3 && item.tn.some((t) => t.includes(q))) return 640;
  if (hanContains(q, [item.n, ...item.tn])) return 600;
  let sum = 0;
  let allLabel = true;
  for (const tok of toks) {
    const l = bestWord(tok, item.words);
    const t = bestWord(tok, item.twords) * 0.8;
    let s = Math.max(l, t);
    if (l < t) allLabel = false;
    if (!s && loose(tok, item.words)) s = 20;
    if (!s) return 0;
    sum += s;
  }
  return sum / toks.length * 5 + (allLabel ? 40 : 0) + shortness;
};

export interface SearchOpts {
  lang?: string;
  learn?: WikiLearn;
  /** Most hits per group. */
  perGroup?: number;
  /** Per kind, when it should differ. */
  limits?: Partial<Record<QsKind, number>>;
  /** Keys picked lately, newest first: a small lift. */
  recent?: string[];
}

/** Groups in the order of their best hit (ties: the kinds' own order). */
export const searchQuick = <T>(index: QsItem<T>[], query: string, opts: SearchOpts = {}): QsGroup<T>[] => {
  const q = fold(query);
  if (!q) return [];
  const toks = meaningful(q.split(' '));
  const lift = new Map((opts.recent ?? []).map((k, i) => [k, 30 - i * 2]));
  const { selected, exact } = matchTopics(q);
  const hints = new Map<string, number>();
  selected.forEach(({ id, destination }, rank) => {
    if (!hints.has('help:' + id)) hints.set('help:' + id, 780 - rank);
    if (!hints.has('module:' + destination)) hints.set('module:' + destination, 590 - rank);
  });
  const learned = learnedTarget(opts.learn, query);
  if (learned && !exact.length) hints.set(learned.startsWith('setting:') ? learned : 'help:' + learned, 830);
  const alternatives = toks.map(tok => [tok, ...synonymsOf(tok, opts.lang ?? 'en')]);
  const byKind = new Map<QsKind, QsHit<T>[]>();
  for (const item of index) {
    let s = Math.max(scoreItem(item, q, toks), hints.get(item.key) ?? 0);
    if (!s && item.kind === 'setting' && alternatives.length && alternatives.every(words =>
      words.some(word => item.words.includes(word) || item.twords.includes(word)))) s = 300;
    if (!s) continue;
    const score = s + Math.max(0, lift.get(item.key) ?? 0);
    const list = byKind.get(item.kind) ?? [];
    list.push({ item, score });
    byKind.set(item.kind, list);
  }
  const groups: QsGroup<T>[] = [];
  for (const kind of QS_KINDS) {
    const hits = byKind.get(kind);
    if (!hits) continue;
    hits.sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label));
    groups.push({ kind, hits: hits.slice(0, opts.limits?.[kind] ?? opts.perGroup ?? 6) });
  }
  return groups.sort((a, b) => b.hits[0].score - a.hits[0].score || QS_KINDS.indexOf(a.kind as QsKind) - QS_KINDS.indexOf(b.kind as QsKind));
};

/** The box empty: what was picked lately, then the given starters. */
export const emptyGroups = <T>(index: QsItem<T>[], recent: string[], starters: string[], max = 8): QsGroup<T>[] => {
  const byKey = new Map(index.map((i) => [i.key, i]));
  const rec = recent.map((k) => byKey.get(k)).filter((i): i is QsItem<T> => !!i).slice(0, max);
  const taken = new Set(rec.map((i) => i.key));
  const start = starters.filter((k) => !taken.has(k)).map((k) => byKey.get(k)).filter((i): i is QsItem<T> => !!i);
  const out: QsGroup<T>[] = [];
  if (rec.length) out.push({ kind: 'recent', hits: rec.map((item) => ({ item, score: 0 })) });
  if (start.length) out.push({ kind: 'suggested', hits: start.map((item) => ({ item, score: 0 })) });
  return out;
};

/** The flat order the arrows walk. */
export const flatHits = <T>(groups: QsGroup<T>[]): QsHit<T>[] => groups.flatMap((g) => g.hits);

/** Tab: the first hit of the next group (Shift: of the previous one), round. */
export const nextGroupStart = (groups: QsGroup[], at: number, back = false): number => {
  if (!groups.length) return 0;
  const starts: number[] = [];
  let n = 0;
  for (const g of groups) {
    starts.push(n);
    n += g.hits.length;
  }
  let gi = starts.length - 1;
  while (gi > 0 && starts[gi] > at) gi--;
  const next = back ? (at > starts[gi] ? gi : gi - 1 + starts.length) % starts.length : (gi + 1) % starts.length;
  return starts[next];
};

export const RECENT_KEY = 'pz_quick_recent';
export const RECENT_MAX = 12;

export const parseRecent = (raw: string | null): string[] => {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};

export const pushRecent = (list: string[], key: string): string[] => [key, ...list.filter((k) => k !== key)].slice(0, RECENT_MAX);
