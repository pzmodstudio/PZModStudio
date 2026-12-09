/** Which Mod List controls stay in sight and which wait under "More filters"; nothing is ever removed. */
export const MOD_LIST_CONTROLS_KEY = 'pz_modlist_controls';

export const MOD_LIST_CONTROLS = [
  'search',
  'stateTabs',
  'sort',
  'autoSort',
  'undo',
  'enableAll',
  'moreTabs',
  'groupBy',
  'groupFilter',
  'source',
  'tags',
  'profileOnly',
  'presets',
  'history',
  'refresh',
] as const;
export type ModListControl = (typeof MOD_LIST_CONTROLS)[number];

/** What is always used: the rest starts folded. */
export const DEFAULT_SHOWN: ModListControl[] = ['search', 'stateTabs', 'sort', 'autoSort', 'undo', 'enableAll'];

/** The filter tabs the "stateTabs" control holds; the others belong to "moreTabs". */
export const MAIN_TABS = ['all', 'enabled', 'disabled'] as const;

export interface ModListControls {
  shown: ModListControl[];
  /** The fold is open. */
  open: boolean;
}

export const DEFAULT_MOD_LIST_CONTROLS: ModListControls = { shown: DEFAULT_SHOWN, open: false };

export const parseModListControls = (raw: string | null | undefined): ModListControls => {
  let d: unknown;
  try {
    d = raw ? JSON.parse(raw) : null;
  } catch {
    d = null;
  }
  if (typeof d !== 'object' || d === null || Array.isArray(d)) return DEFAULT_MOD_LIST_CONTROLS;
  const o = d as Record<string, unknown>;
  const shown = Array.isArray(o.shown) ? MOD_LIST_CONTROLS.filter((c) => (o.shown as unknown[]).includes(c)) : DEFAULT_SHOWN;
  return { shown, open: o.open === true };
};

export const isShown = (s: ModListControls, c: ModListControl) => s.shown.includes(c);
export const toggleShown = (s: ModListControls, c: ModListControl, on: boolean): ModListControls => ({
  ...s,
  shown: MOD_LIST_CONTROLS.filter((x) => (x === c ? on : s.shown.includes(x))),
});
/** In the fold, in the order the checklist lists them. */
export const folded = (s: ModListControls): ModListControl[] => MOD_LIST_CONTROLS.filter((c) => !s.shown.includes(c));
export const isDefaultControls = (s: ModListControls) => s.shown.join() === DEFAULT_SHOWN.join();

/** The filters as set now, for the chips. */
export interface FilterValues {
  stateFilter: string;
  groupBy: string;
  groupFilter: string;
  source: string;
  tag: string;
  /** "Show everything" instead of the profile's own mods. */
  everyMod: boolean;
  search: string;
  sort: string;
}

export interface FilterChip {
  control: ModListControl;
  /** What the chip says after its label: a value, or nothing for a plain switch. */
  value: string;
}

/**
 * Filters that narrow or rearrange the list while their control is out of sight: a chip each, so
 * the player never wonders why rows are missing. A chip's × puts that filter back to its default.
 */
export const hiddenFilterChips = (s: ModListControls, v: FilterValues): FilterChip[] => {
  const out: FilterChip[] = [];
  const away = (c: ModListControl) => !s.shown.includes(c) && !s.open;
  if (v.search && away('search')) out.push({ control: 'search', value: v.search });
  const mainTab = (MAIN_TABS as readonly string[]).includes(v.stateFilter);
  if (v.stateFilter !== 'all' && away(mainTab ? 'stateTabs' : 'moreTabs')) out.push({ control: mainTab ? 'stateTabs' : 'moreTabs', value: v.stateFilter });
  if (v.sort !== 'order' && away('sort')) out.push({ control: 'sort', value: v.sort });
  if (v.groupBy !== 'none' && away('groupBy')) out.push({ control: 'groupBy', value: v.groupBy });
  if (v.groupFilter !== 'all' && away('groupFilter')) out.push({ control: 'groupFilter', value: v.groupFilter });
  if (v.source !== 'all' && away('source')) out.push({ control: 'source', value: v.source });
  if (v.tag !== 'all' && away('tags')) out.push({ control: 'tags', value: v.tag });
  if (v.everyMod && away('profileOnly')) out.push({ control: 'profileOnly', value: '' });
  return out;
};
