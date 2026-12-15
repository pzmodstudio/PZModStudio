import { Slot, ringCount } from './radialRules';

/**
 * Where a menu was: which group rings were opened on the way and which of their rings showed.
 * Kept when an item opens a panel ("Look…"), so closing that panel brings the menu back at the
 * same place and the same level instead of losing it.
 */
export interface MenuStep {
  /** The group opened to get here (none for the menu's own items). */
  title?: string;
  /** Which of its rings (1 the first, 2 behind "More…"…). */
  level: number;
}

type Item = { label: string; slot?: Slot; children?: Item[] };

export interface MenuFrame<T> {
  items: T[];
  level: number;
  title?: string;
}

/**
 * The rings to show for `path` on `items`: each group found again by its name (the menu is built
 * anew, so its objects differ), each level kept within the rings the items now take. A group no
 * longer there ends the way where it was.
 */
export const framesFor = <T extends Item>(items: T[], path: MenuStep[] | null | undefined): MenuFrame<T>[] => {
  const clamp = (list: T[], level: number) => Math.max(1, Math.min(level, ringCount(list)));
  const frames: MenuFrame<T>[] = [{ items, level: clamp(items, path?.[0]?.level ?? 1) }];
  for (const step of path?.slice(1) ?? []) {
    const group = frames[frames.length - 1].items.find((i) => i.label === step.title && (i.children?.length ?? 0) > 0);
    if (!group) break;
    const children = group.children as T[];
    frames.push({ items: children, level: clamp(children, step.level), title: group.label });
  }
  return frames;
};

/** The way to the frames shown, to keep. */
export const pathOf = (frames: MenuFrame<unknown>[]): MenuStep[] => frames.map((f) => (f.title ? { title: f.title, level: f.level } : { level: f.level }));

type Offered = { label: string; slot?: string; separatorBefore?: boolean };

/**
 * A thing's own items (a mod's detail) first, then what the place around it offers (the screen's
 * look, the window's buttons) after a line: the same item twice is said once (the thing's), and
 * the place's items take free directions on the ring, never the thing's.
 */
export const withOffered = <T extends Offered>(offered: T[], rest: T[]): T[] => {
  if (offered.length === 0) return rest;
  const have = new Set(offered.map((i) => i.label));
  const tail = rest
    .filter((i) => !have.has(i.label))
    .map((i, n) => {
      const free: T = { ...i, separatorBefore: n === 0 ? true : i.separatorBefore };
      delete free.slot;
      return free;
    });
  return [...offered, ...tail];
};

/**
 * The keys of a ring's two groups of elements (the ring itself, and its labels and icons), from
 * where it is: a ring change replaces both whole, and the two never share a key (with one key for
 * both, React lost track of the old ring and left it on screen, its lit "More…" wedge showing
 * through the new ring's empty places).
 */
export const ringKeys = (path: MenuStep[]) => {
  const id = path.map((s) => `${s.title ?? ''}@${s.level}`).join('/');
  return { ring: `ring:${id}`, labels: `labels:${id}` };
};

/** What the ring shows and what is lit on it. */
export interface RingState<F> {
  stack: F[];
  hover: Slot | null;
  pressed: Slot | null;
  dir: 'in' | 'deeper' | 'back';
}

type Framed = { items: unknown[]; level: number; title?: string };

/**
 * The next ring: "More…" (`more`), a group (`into`, its items and name) or back one (`back`; null:
 * the first ring, so the menu closes). Nothing stays lit or pressed from the ring before.
 */
export const moveRing = <F extends Framed>(s: RingState<F>, move: { more: true } | { into: { items: F['items']; title: string } } | { back: true }): RingState<F> | null => {
  const top = s.stack[s.stack.length - 1];
  let stack: F[];
  let dir: 'deeper' | 'back';
  if ('more' in move) {
    stack = [...s.stack.slice(0, -1), { ...top, level: top.level + 1 }];
    dir = 'deeper';
  } else if ('into' in move) {
    stack = [...s.stack, { items: move.into.items, level: 1, title: move.into.title } as F];
    dir = 'deeper';
  } else {
    if (top.level > 1) stack = [...s.stack.slice(0, -1), { ...top, level: top.level - 1 }];
    else if (s.stack.length > 1) stack = s.stack.slice(0, -1);
    else return null;
    dir = 'back';
  }
  return { stack, hover: null, pressed: null, dir };
};
