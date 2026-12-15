export type Run<T> = { kind: 'one'; item: T } | { kind: 'run'; key: string; items: T[] };

export const FOLD_MIN = 3;

export const runsBy = <T,>(items: T[], keyOf: (item: T) => string | null, min = FOLD_MIN): Run<T>[] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const placed = new Set<string>();
  const out: Run<T>[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const group = key !== null ? groups.get(key) : undefined;
    if (key === null || !group || group.length < min) out.push({ kind: 'one', item });
    else if (!placed.has(key)) {
      placed.add(key);
      out.push({ kind: 'run', key, items: group });
    }
  }
  return out;
};

export type Folds = Record<string, boolean>;

export const parseFolds = (raw: string | null): Folds => {
  try {
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, b]) => typeof b === 'boolean')) as Folds;
  } catch {
    return {};
  }
};

export const isFolded = (folds: Folds, id: string, byDefault: boolean): boolean => folds[id] ?? byDefault;

export const toggleFold = (folds: Folds, id: string, byDefault: boolean): Folds => ({ ...folds, [id]: !isFolded(folds, id, byDefault) });
