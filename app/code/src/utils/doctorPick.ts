import { ModGroup, ModInfo } from '../types';

export const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿¡]/g, '')
    .trim();

export const editDistance = (a: string, b: string): number => {
  if (a === b) return 0;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
};

export const modByName = (typed: string, mods: ModInfo[]): ModInfo[] => {
  const q = plain(typed).replace(/^"|"$/g, '');
  if (!q) return [];
  const exact = mods.filter((m) => plain(m.name) === q || plain(m.mod_id) === q);
  if (exact.length) return exact.slice(0, 1);
  const holding = mods.filter((m) => plain(m.name).includes(q) || plain(m.mod_id).includes(q));
  if (holding.length) return holding;
  if (q.length < 5) return [];
  return mods.filter((m) => editDistance(plain(m.name), q) <= 2 || editDistance(plain(m.mod_id), q) <= 2);
};

const ALIASES_KEY = 'pz_doctor_aliases';

const loadAliases = (): Record<string, string> => {
  try {
    return typeof localStorage === 'undefined' ? {} : (JSON.parse(localStorage.getItem(ALIASES_KEY) || '{}') as Record<string, string>);
  } catch {
    return {};
  }
};

export const rememberAlias = (typed: string, modId: string): void => {
  const key = plain(typed);
  if (key.length < 2 || typeof localStorage === 'undefined') return;
  const all = loadAliases();
  all[key] = modId;
  localStorage.setItem(ALIASES_KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-200))));
};

export const pickMods = (typed: string, mods: ModInfo[], max = 8): ModInfo[] => {
  const q = plain(typed);
  if (q.length < 2) return [];
  const aliases = loadAliases();
  const byAlias = Object.entries(aliases)
    .filter(([alias]) => alias === q || alias.startsWith(q))
    .map(([, id]) => mods.find((m) => m.mod_id === id))
    .filter((m): m is ModInfo => !!m);
  const out = [...byAlias, ...modByName(q, mods)];
  return out.filter((m, i) => out.indexOf(m) === i).slice(0, max);
};

export type WhenChoice = 'today' | 'update' | 'always';

export const sinceOf = (when: WhenChoice, updateAt: number | null, now: Date = new Date()): number | null => {
  if (when === 'always') return null;
  if (when === 'update') return updateAt;
  return Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000);
};

export interface WhyInList {
  neededBy: ModInfo[];
  groups: string[];
}

export const whyInList = (mod: ModInfo, mods: ModInfo[], groups: ModGroup[]): WhyInList => ({
  neededBy: mods.filter((m) => m.enabled && (m.dependencies ?? []).some((d) => d.replace(/^\\/, '') === mod.mod_id)),
  groups: groups.filter((g) => g.mods.includes(mod.mod_id)).map((g) => g.name),
});

export type SuggestedGroup = { group: string; mods: ModInfo[]; reason: 'title' | 'dependency' };

export const suggestGroups = (active: ModInfo[], grouped: Set<string>, all: ModInfo[]): SuggestedGroup[] => {
  const free = [...new Map(active.filter((m) => !grouped.has(m.mod_id) && !m.not_installed).map((m) => [m.mod_id, m])).values()];
  const out: SuggestedGroup[] = [];
  const taken = new Set<string>();
  const generic = new Set(['the', 'a', 'an', 'more', 'better', 'mod', 'mods', 'b42', 'b41', 'pz', 'project', 'zomboid', 'simple', 'improved', 'realistic', 'new']);
  const byWord = new Map<string, ModInfo[]>();
  for (const m of free) {
    const word = plain(m.name).split(/[^\p{L}\p{N}]+/u).find((w) => w.length >= (/\p{Script=Han}/u.test(w) ? 2 : 4) && /\p{L}/u.test(w) && !generic.has(w));
    if (word) byWord.set(word, [...(byWord.get(word) ?? []), m]);
  }
  for (const [word, list] of [...byWord.entries()].sort((a, b) => b[1].length - a[1].length)) {
    if (list.length < 3) continue;
    const name = list[0].name.split(/[\s\-_:[\]()]+/).find((w) => plain(w) === word) ?? word;
    out.push({ group: name, mods: list, reason: 'title' });
    list.forEach((m) => taken.add(m.mod_id));
  }
  const byNeed = new Map<string, ModInfo[]>();
  for (const m of free.filter((x) => !taken.has(x.mod_id))) {
    for (const id of new Set((m.dependencies ?? []).map((dep) => dep.replace(/^\\/, '').trim()).filter(Boolean))) {
      byNeed.set(id, [...(byNeed.get(id) ?? []), m]);
    }
  }
  for (const [dep, list] of [...byNeed.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const rest = list.filter((m) => !taken.has(m.mod_id));
    if (rest.length < 3) continue;
    const lib = all.find((m) => m.mod_id === dep);
    out.push({ group: lib?.name ?? dep, mods: rest, reason: 'dependency' });
    rest.forEach((m) => taken.add(m.mod_id));
  }
  return out.slice(0, 4);
};
