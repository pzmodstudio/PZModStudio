/** Windows inside the app, like Windows: a window = { id, kind, target, rect, state }. Pure; the store is services/windows. */

export type WinKind = 'doctor' | 'news' | 'mod' | 'workshop' | 'collection' | 'profile' | 'help' | 'diagnosis' | 'metrics';
export type WinState = 'normal' | 'minimised' | 'maximised';
export type HalfZone = 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type SnapZone = HalfZone | 'max';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a window shows; it can move to another page and back. */
export interface WinPage {
  kind: WinKind;
  target: string;
  title: string;
  /** A picture for the taskbar's preview (a Workshop preview). */
  thumb?: string;
}

export interface AppWin extends WinPage {
  id: string;
  /** Its floating place; a snap or maximise shows it elsewhere and gives it back. */
  rect: Rect;
  state: WinState;
  /** Minimised from maximised: it comes back maximised. */
  wasMax: boolean;
  snap: HalfZone | null;
  z: number;
  back: WinPage[];
  /** Drawn by its owner (the help); the manager keeps its order and taskbar button. */
  external?: boolean;
}

export interface WinsState {
  wins: AppWin[];
  z: number;
  seq: number;
}

export const EMPTY_WINS: WinsState = { wins: [], z: 0, seq: 0 };
export const WIN_MIN = { w: 340, h: 220 };
const GAP = 4;
const CASCADE = 28;

const SIZE: Record<WinKind, { w: number; h: number }> = {
  mod: { w: 560, h: 680 },
  workshop: { w: 900, h: 700 },
  collection: { w: 900, h: 700 },
  profile: { w: 520, h: 620 },
  help: { w: 440, h: 640 },
  doctor: { w: 514, h: 660 },
  news: { w: 650, h: 660 },
  metrics: { w: 520, h: 570 },
  diagnosis: { w: 500, h: 640 },
};

/** A viewer goes to the taskbar when the background is clicked; the help stays (it is read while working). */
export type OutsideRule = 'minimise' | 'keep';
export const outsideRule = (kind: WinKind): OutsideRule => (kind === 'help' || kind === 'doctor' ? 'keep' : 'minimise');

/** Inside the area, the minimum size winning when the area is smaller. */
export const clampRect = (r: Rect, area: Rect): Rect => {
  const w = Math.max(WIN_MIN.w, Math.min(area.w - GAP * 2, r.w));
  const h = Math.max(WIN_MIN.h, Math.min(area.h - GAP * 2, r.h));
  const x = Math.max(area.x + GAP, Math.min(area.x + area.w - w - GAP, r.x));
  const y = Math.max(area.y + GAP, Math.min(area.y + area.h - h - GAP, r.y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
};

/** A new window: its kind's size, centred, each next one a step down and right. */
export const cascadeRect = (kind: WinKind, area: Rect, n: number): Rect => {
  const s = SIZE[kind];
  const w = Math.min(s.w, area.w - GAP * 2);
  const h = Math.min(s.h, area.h - GAP * 2);
  const step = (n % 6) * CASCADE;
  return clampRect({ x: area.x + (area.w - w) / 2 - CASCADE * 2 + step, y: area.y + Math.max(GAP, (area.h - h) / 2 - CASCADE * 2) + step, w, h }, area);
};

export const zoneRect = (zone: SnapZone, area: Rect): Rect => {
  const hw = Math.floor(area.w / 2);
  const hh = Math.floor(area.h / 2);
  const left = { x: area.x, w: hw };
  const right = { x: area.x + hw, w: area.w - hw };
  const top = { y: area.y, h: hh };
  const bottom = { y: area.y + hh, h: area.h - hh };
  switch (zone) {
    case 'max':
      return { ...area };
    case 'left':
      return { ...left, y: area.y, h: area.h };
    case 'right':
      return { ...right, y: area.y, h: area.h };
    case 'top-left':
      return { ...left, ...top };
    case 'top-right':
      return { ...right, ...top };
    case 'bottom-left':
      return { ...left, ...bottom };
    case 'bottom-right':
      return { ...right, ...bottom };
  }
};

/** Where a drag would snap: the sides give halves, near a corner quarters, the top maximises. */
export const zoneAt = (p: { x: number; y: number }, area: Rect, edge = 14, corner = 90): SnapZone | null => {
  const atLeft = p.x <= area.x + edge;
  const atRight = p.x >= area.x + area.w - edge;
  const nearTop = p.y <= area.y + corner;
  const nearBottom = p.y >= area.y + area.h - corner;
  if (atLeft || atRight) {
    const side = atLeft ? 'left' : 'right';
    if (nearTop) return `top-${side}`;
    if (nearBottom) return `bottom-${side}`;
    return side;
  }
  if (p.y <= area.y + edge) return 'max';
  return null;
};

/** Where it shows now. */
export const shownRect = (w: AppWin, area: Rect): Rect => (w.state === 'maximised' ? { ...area } : w.snap ? zoneRect(w.snap, area) : w.rect);

const isVisible = (w: AppWin) => w.state !== 'minimised';
export const frontWin = (s: WinsState): AppWin | null => s.wins.filter(isVisible).reduce<AppWin | null>((a, w) => (!a || w.z > a.z ? w : a), null);
/** Most recently used first, minimised ones too (Ctrl+Tab). */
export const mruOrder = (s: WinsState): AppWin[] => [...s.wins].sort((a, b) => b.z - a.z);

const patch = (s: WinsState, id: string, f: (w: AppWin) => AppWin): WinsState => ({ ...s, wins: s.wins.map((w) => (w.id === id ? f(w) : w)) });

export const focusWin = (s: WinsState, id: string): WinsState => {
  const w = s.wins.find((x) => x.id === id);
  if (!w) return s;
  const z = s.z + 1;
  return { ...patch(s, id, (x) => ({ ...x, z, state: x.state === 'minimised' ? (x.wasMax ? 'maximised' : 'normal') : x.state })), z };
};

/** The same page open already comes to front; else a new window, cascaded. */
export const openWin = (s: WinsState, page: WinPage, area: Rect, external = false): WinsState => {
  const had = s.wins.find((w) => w.kind === page.kind && w.target === page.target);
  if (had) return focusWin(page.title && page.title !== had.title ? patch(s, had.id, (w) => ({ ...w, title: page.title })) : s, had.id);
  const z = s.z + 1;
  const win: AppWin = { ...page, id: `w${s.seq + 1}`, rect: cascadeRect(page.kind, area, s.wins.length), state: 'normal', wasMax: false, snap: null, z, back: [], ...(external ? { external } : {}) };
  return { wins: [...s.wins, win], z, seq: s.seq + 1 };
};

export const minimiseWin = (s: WinsState, id: string): WinsState => patch(s, id, (w) => (w.state === 'minimised' ? w : { ...w, wasMax: w.state === 'maximised', state: 'minimised' }));

export const toggleMaxWin = (s: WinsState, id: string): WinsState => {
  const w = s.wins.find((x) => x.id === id);
  if (!w) return s;
  const next = patch(s, id, (x) => ({ ...x, state: x.state === 'maximised' ? 'normal' : 'maximised', wasMax: false }));
  return focusWin(next, id);
};

export const closeWin = (s: WinsState, id: string): WinsState => ({ ...s, wins: s.wins.filter((w) => w.id !== id) });
export const closeKind = (s: WinsState, kind: WinKind): WinsState => ({ ...s, wins: s.wins.filter((w) => w.kind !== kind || w.external) });

/** Dragged or resized by hand: floating again, at that place. */
export const placeWin = (s: WinsState, id: string, rect: Rect, area: Rect): WinsState => patch(s, id, (w) => ({ ...w, rect: clampRect(rect, area), snap: null, state: 'normal', wasMax: false }));

export const snapWin = (s: WinsState, id: string, zone: SnapZone): WinsState => {
  const next = patch(s, id, (w) => (zone === 'max' ? { ...w, state: 'maximised', snap: null, wasMax: false } : { ...w, state: 'normal', snap: zone, wasMax: false }));
  return focusWin(next, id);
};

export const navigateWin = (s: WinsState, id: string, page: WinPage): WinsState =>
  patch(s, id, (w) => ({ ...w, back: [...w.back, { kind: w.kind, target: w.target, title: w.title, thumb: w.thumb }], kind: page.kind, target: page.target, title: page.title, thumb: page.thumb }));

export const backWin = (s: WinsState, id: string): WinsState =>
  patch(s, id, (w) => {
    const prev = w.back[w.back.length - 1];
    return prev ? { ...w, ...prev, back: w.back.slice(0, -1) } : w;
  });

export const setWinMeta = (s: WinsState, id: string, meta: { title?: string; thumb?: string }): WinsState => {
  const w = s.wins.find((x) => x.id === id);
  if (!w || ((meta.title === undefined || meta.title === w.title) && (meta.thumb === undefined || meta.thumb === w.thumb))) return s;
  return patch(s, id, (x) => ({ ...x, ...(meta.title ? { title: meta.title } : {}), ...(meta.thumb ? { thumb: meta.thumb } : {}) }));
};

/** The app's window changed size: every floating window fits in it again. */
export const refitWins = (s: WinsState, area: Rect): WinsState => {
  let changed = false;
  const wins = s.wins.map((w) => {
    const rect = clampRect(w.rect, area);
    if (rect.x === w.rect.x && rect.y === w.rect.y && rect.w === w.rect.w && rect.h === w.rect.h) return w;
    changed = true;
    return { ...w, rect };
  });
  return changed ? { ...s, wins } : s;
};

/** A taskbar button: back if minimised, away if it is the one in front, else to the front. */
export const taskClick = (s: WinsState, id: string): WinsState => {
  const w = s.wins.find((x) => x.id === id);
  if (!w) return s;
  if (w.state !== 'minimised' && frontWin(s)?.id === id) return minimiseWin(s, id);
  return focusWin(s, id);
};

/** A click on the background: the viewers showing go to the taskbar. */
export const outsideClick = (s: WinsState): WinsState => {
  const hit = s.wins.filter((w) => isVisible(w) && outsideRule(w.kind) === 'minimise');
  return hit.reduce((acc, w) => minimiseWin(acc, w.id), s);
};

/** One taskbar button per kind, in the order the kinds were first opened. */
export const taskbarGroups = (s: WinsState): { kind: WinKind; wins: AppWin[] }[] => {
  const groups = new Map<WinKind, AppWin[]>();
  for (const w of s.wins) groups.set(w.kind, [...(groups.get(w.kind) ?? []), w]);
  return [...groups].map(([kind, wins]) => ({ kind, wins }));
};

/** A window's picture when it is a web one (a Workshop preview); local or missing: null. */
export const webThumb = (w: Pick<AppWin, 'thumb'>): string | null => (w.thumb && /^https:\/\//.test(w.thumb) ? w.thumb : null);

/**
 * Which window a taskbar button shows the face of: the one in front when it is in the group,
 * else the one used last (highest z).
 */
export const taskbarFace = (wins: AppWin[], frontId: string | undefined): AppWin | undefined =>
  wins.find((w) => w.id === frontId) ?? wins.reduce<AppWin | undefined>((a, w) => (!a || w.z > a.z ? w : a), undefined);

export const oppositeHalf = (zone: SnapZone): HalfZone | null => (zone === 'left' ? 'right' : zone === 'right' ? 'left' : null);

/** After a snap to one half: the other windows that could fill the other half, latest first. */
export const assistCandidates = (s: WinsState, id: string): AppWin[] => mruOrder(s).filter((w) => w.id !== id && !w.external);

/** Ctrl+Tab's next pick. */
export const switchStep = (index: number, count: number, dir: 1 | -1): number => (count <= 0 ? 0 : (((index + dir) % count) + count) % count);

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}
/** Where the keyboard is: inside a window or not, in a text field (or code editor) or not, a modal open. */
export interface KeyScope {
  inWindow: boolean;
  text: boolean;
  modal: boolean;
}
export type WinKeyAction = 'cycle' | 'cycle-back' | 'close' | 'max' | 'min' | 'snap-left' | 'snap-right';

/** Which window shortcut a key is, if any. Text keeps its keys (Ctrl+arrows move by word there). */
export const winKeyAction = (e: KeyLike, scope: KeyScope, count: number, hasFront: boolean): WinKeyAction | null => {
  if (scope.modal || count === 0 || e.altKey || e.metaKey) return null;
  if (e.ctrlKey && e.key === 'Tab') return e.shiftKey ? 'cycle-back' : 'cycle';
  if (!hasFront) return null;
  if (!e.ctrlKey && !e.shiftKey && e.key === 'Escape') return scope.inWindow && !scope.text ? 'close' : null;
  if (!e.ctrlKey || e.shiftKey) return null;
  if (e.key.toLowerCase() === 'w') return scope.inWindow || !scope.text ? 'close' : null;
  if (scope.text) return null;
  return ({ ArrowUp: 'max', ArrowDown: 'min', ArrowLeft: 'snap-left', ArrowRight: 'snap-right' } as const)[e.key as 'ArrowUp'] ?? null;
};

/** Ctrl+Down: a maximised or snapped window comes back to floating first, then goes to the taskbar. */
export const keyDown = (s: WinsState, id: string): WinsState => {
  const w = s.wins.find((x) => x.id === id);
  if (!w) return s;
  if (w.state === 'maximised') return patch(s, id, (x) => ({ ...x, state: 'normal' }));
  if (w.snap) return patch(s, id, (x) => ({ ...x, snap: null }));
  return minimiseWin(s, id);
};

/** Its place in the stack, 1 at the back: the z-index inside the windows' layer. */
export const stackIndex = (s: WinsState, id: string): number => [...s.wins].sort((a, b) => a.z - b.z).findIndex((w) => w.id === id) + 1;
