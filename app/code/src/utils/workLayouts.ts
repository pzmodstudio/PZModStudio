import type { TaskbarSettings } from './taskbar';

/** Work layouts: where the modules go (column, bar or a thin rail) and how the bar behaves. */
export const WORK_LAYOUTS_KEY = 'pz_work_layouts';

export const BUILT_IN_LAYOUTS = ['column', 'bar', 'compact'] as const;
export type BuiltInLayout = (typeof BUILT_IN_LAYOUTS)[number];

export type ColumnShape = 'full' | 'icons' | 'none';
export type ColumnView = 'list' | 'grid' | 'banner';
export type BarShape = 'shown' | 'auto' | 'off';

/** What a layout of the player's own keeps. */
export interface LayoutSpec {
  column: ColumnShape;
  bar: BarShape;
  position: 'bottom' | 'top';
  view: ColumnView;
  cols: 2 | 3;
}

export interface OwnLayout {
  id: string;
  name: string;
  spec: LayoutSpec;
}

export interface WorkLayouts {
  active: string;
  own: OwnLayout[];
  /** Each profile remembers its own layout. */
  perProfile: boolean;
  byProfile: Record<string, string>;
}

export const DEFAULT_WORK_LAYOUTS: WorkLayouts = { active: 'column', own: [], perProfile: false, byProfile: {} };
export const NAME_MAX = 40;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const pick = <T extends string>(v: unknown, all: readonly T[], fallback: T): T => (all.includes(v as T) ? (v as T) : fallback);

export const parseSpec = (v: unknown): LayoutSpec => {
  const d = isObj(v) ? v : {};
  const column = pick(d.column, ['full', 'icons', 'none'] as const, 'full');
  const bar = pick(d.bar, ['shown', 'auto', 'off'] as const, 'shown');
  return {
    column,
    // Without a column the bar holds the modules: it never goes away.
    bar: column === 'none' && bar === 'off' ? 'shown' : bar,
    position: d.position === 'top' ? 'top' : 'bottom',
    view: pick(d.view, ['list', 'grid', 'banner'] as const, 'list'),
    cols: d.cols === 3 ? 3 : 2,
  };
};

export const parseWorkLayouts = (raw: string | null | undefined): WorkLayouts => {
  let data: unknown;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!isObj(data)) return DEFAULT_WORK_LAYOUTS;
  const own: OwnLayout[] = [];
  if (Array.isArray(data.own))
    for (const o of data.own) {
      if (!isObj(o) || typeof o.id !== 'string' || !o.id.startsWith('own:') || own.some((x) => x.id === o.id)) continue;
      const name = typeof o.name === 'string' ? o.name.trim().slice(0, NAME_MAX) : '';
      if (name) own.push({ id: o.id, name, spec: parseSpec(o.spec) });
    }
  const known = (id: unknown): id is string => typeof id === 'string' && ((BUILT_IN_LAYOUTS as readonly string[]).includes(id) || own.some((o) => o.id === id));
  const byProfile: Record<string, string> = {};
  if (isObj(data.byProfile)) for (const [p, id] of Object.entries(data.byProfile)) if (known(id)) byProfile[p] = id;
  return { active: known(data.active) ? data.active : 'column', own, perProfile: data.perProfile === true, byProfile };
};

export const isLayout = (s: WorkLayouts, id: string): boolean => (BUILT_IN_LAYOUTS as readonly string[]).includes(id) || s.own.some((o) => o.id === id);

/** The layout in use: the profile's own when each profile keeps one, else the one chosen last. */
export const resolveLayout = (s: WorkLayouts, profileId: string | null): string => {
  const mine = s.perProfile && profileId ? s.byProfile[profileId] : undefined;
  if (mine && isLayout(s, mine)) return mine;
  return isLayout(s, s.active) ? s.active : 'column';
};

/** Picks a layout: for the profile in use when each keeps its own, and as the one for everything else. */
export const chooseLayout = (s: WorkLayouts, id: string, profileId: string | null): WorkLayouts => {
  if (!isLayout(s, id)) return s;
  if (s.perProfile && profileId) return { ...s, byProfile: { ...s.byProfile, [profileId]: id } };
  return { ...s, active: id };
};

/** The layouts in the order the switcher offers them. */
export const layoutIds = (s: WorkLayouts): string[] => [...BUILT_IN_LAYOUTS, ...s.own.map((o) => o.id)];

/** The one after `current`, round. */
export const nextLayout = (s: WorkLayouts, current: string): string => {
  const all = layoutIds(s);
  return all[(all.indexOf(current) + 1) % all.length];
};

export const setPerProfile = (s: WorkLayouts, on: boolean, profileId: string | null): WorkLayouts => {
  if (on === s.perProfile) return s;
  if (!on) return { ...s, perProfile: false, active: resolveLayout(s, profileId) };
  return { ...s, perProfile: true, byProfile: profileId ? { ...s.byProfile, [profileId]: s.active } : s.byProfile };
};

/** Saves `spec` under `name` (the same name replaces it) and makes it the one in use. */
export const saveOwnLayout = (s: WorkLayouts, name: string, spec: LayoutSpec, profileId: string | null): { state: WorkLayouts; id: string } => {
  const clean = name.trim().slice(0, NAME_MAX);
  if (!clean) return { state: s, id: resolveLayout(s, profileId) };
  const same = s.own.find((o) => o.name.toLowerCase() === clean.toLowerCase());
  let id = same?.id;
  if (!id) {
    let n = s.own.length + 1;
    while (s.own.some((o) => o.id === `own:${n}`)) n += 1;
    id = `own:${n}`;
  }
  const own = same ? s.own.map((o) => (o.id === id ? { ...o, name: clean, spec: parseSpec(spec) } : o)) : [...s.own, { id: id!, name: clean, spec: parseSpec(spec) }];
  return { state: chooseLayout({ ...s, own }, id!, profileId), id: id! };
};

export const renameOwnLayout = (s: WorkLayouts, id: string, name: string): WorkLayouts => {
  const clean = name.trim().slice(0, NAME_MAX);
  return clean ? { ...s, own: s.own.map((o) => (o.id === id ? { ...o, name: clean } : o)) } : s;
};

export const updateOwnLayout = (s: WorkLayouts, id: string, patch: Partial<LayoutSpec>): WorkLayouts => ({
  ...s,
  own: s.own.map((o) => (o.id === id ? { ...o, spec: parseSpec({ ...o.spec, ...patch }) } : o)),
});

/** Removes one; what used it goes back to Column. */
export const removeOwnLayout = (s: WorkLayouts, id: string): WorkLayouts => {
  const byProfile = Object.fromEntries(Object.entries(s.byProfile).filter(([, v]) => v !== id));
  return { ...s, own: s.own.filter((o) => o.id !== id), active: s.active === id ? 'column' : s.active, byProfile };
};

export interface Effective {
  column: ColumnShape;
  bar: TaskbarSettings;
  /** Set only by a layout of the player's own; else the column's own view. */
  view?: ColumnView;
  cols?: 2 | 3;
}

/** What the screen shows under a layout. Column is today's: the folded state and the bar's settings as kept. */
export const effectiveLayout = (s: WorkLayouts, id: string, base: { collapsed: boolean; taskbar: TaskbarSettings }): Effective => {
  const pos = base.taskbar.position;
  if (id === 'bar') return { column: 'none', bar: { on: true, position: pos, autoHide: false } };
  if (id === 'compact') return { column: 'icons', bar: { on: true, position: pos, autoHide: true } };
  const own = s.own.find((o) => o.id === id);
  if (!own) return { column: base.collapsed ? 'icons' : 'full', bar: base.taskbar };
  const { spec } = own;
  return { column: spec.column, bar: { on: spec.bar !== 'off', position: spec.position, autoHide: spec.bar === 'auto' }, view: spec.view, cols: spec.cols };
};

/** The screen as it is now, to keep as a layout of the player's own. */
export const captureSpec = (e: Effective, view: ColumnView, cols: 2 | 3): LayoutSpec =>
  parseSpec({ column: e.column, bar: !e.bar.on ? 'off' : e.bar.autoHide ? 'auto' : 'shown', position: e.bar.position, view: e.view ?? view, cols: e.cols ?? cols });

export const layoutName = (s: WorkLayouts, id: string, t: (k: string) => string): string =>
  s.own.find((o) => o.id === id)?.name ?? t(`layouts.${(BUILT_IN_LAYOUTS as readonly string[]).includes(id) ? id : 'column'}`);
