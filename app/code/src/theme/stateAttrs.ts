import type { HealthIssue, IssueState } from '../types';
import type { SourceKind } from '../components/common/SourceBadge';
import { issueStateOf } from '../utils/issueState';
import { GROUP_COLOR_KEYS } from '../utils/groupPanel';
import { isStudioPackage, isStudioMod } from '../utils/studioMods';

/**
 * The state attributes a kit draws by (private/forge-brief/RESPUESTA-A-FORGE.md, section 3): what
 * the app already knows about a mod row, a group heading, a finding or a button, said as `data-*`
 * on the element so a kit's CSS can read it. Pure and cheap (one call per row, from props the row
 * already has); no Studio CSS draws with them, so Glass and Classic look the same.
 *
 * Booleans: `data-on` is always "true" or "false"; the others are there ("true") or absent, so a
 * kit writes `[data-selected]`.
 */

export type Attrs = Record<string, string | undefined>;

/** The worst a mod row has, for a kit: ok | warn | error | conflict | missing | loading. */
export type RowState = 'ok' | 'warn' | 'error' | 'conflict' | 'missing' | 'loading';
export const ROW_STATES: RowState[] = ['ok', 'warn', 'error', 'conflict', 'missing', 'loading'];

/** Where a mod comes from, for a kit: the Workshop, a folder of its own, the Studio, Nexus. */
export type KitSource = 'steam' | 'local' | 'studio' | 'nexus';
export const KIT_SOURCES: KitSource[] = ['steam', 'local', 'studio', 'nexus'];
/** The source tag's kinds (common/SourceBadge) in the four words a kit gets: copies and uploads are local. */
export const kitSourceOf = (kind: SourceKind): KitSource => (kind === 'steam' || kind === 'studio' || kind === 'nexus' ? kind : 'local');

/** Findings that are two mods against each other (a kit may draw them apart from a plain warning). */
const CONFLICT_CODES = new Set(['incompatible', 'community_incompatible', 'java_patch_overlap', 'function_overridden', 'translation_conflict', 'two_mod_managers']);
export const isConflictCode = (code: string): boolean => CONFLICT_CODES.has(code) || code.includes('conflict');

/** Something to do (act / recommended): what lights a row; "nothing to do" and "already fixed" do not. */
const toDo = (i: HealthIssue) => {
  const s = issueStateOf(i);
  return (s === 'act' || s === 'recommended') && i.severity !== 'info';
};

/**
 * A row's state from Diagnostics' findings about that mod: `null` findings = the check is not back
 * yet (loading); a mod not on this PC is missing; then error > conflict > warn > ok.
 */
export const rowStateOf = (issues: readonly HealthIssue[] | null | undefined, installed = true): RowState => {
  if (!installed) return 'missing';
  if (issues == null) return 'loading';
  const live = issues.filter(toDo);
  if (live.some((i) => i.severity === 'error')) return 'error';
  if (live.some((i) => isConflictCode(i.code))) return 'conflict';
  return live.length > 0 ? 'warn' : 'ok';
};

const flag = (b: boolean | undefined): string | undefined => (b ? 'true' : undefined);

export interface ModRowAttrInput {
  id: string;
  on: boolean;
  state: RowState;
  selected?: boolean;
  /** Hidden from the list by the player (shown dimmed). */
  hidden?: boolean;
  source?: KitSource | null;
  favorite?: boolean;
  /** Its first group with a colour. */
  groupColor?: string | null;
  /** Measured load time (ms), when known. */
  loadMs?: number | null;
  /** Errors the game blamed on it in the last session. */
  errors?: number | null;
}

/** The attributes of a mod row (.pz-row in the Mod List, .pz-mi in the other lists). */
export const modRowAttrs = (r: ModRowAttrInput): Attrs => ({
  'data-on': r.on ? 'true' : 'false',
  'data-state': r.state,
  'data-selected': flag(r.selected),
  'data-hidden': flag(r.hidden),
  'data-studio': flag(isStudioMod(r.id) && !isStudioPackage(r.id)),
  'data-package': flag(isStudioPackage(r.id)),
  'data-source': r.source ?? undefined,
  'data-favorite': flag(r.favorite),
  'data-group-color': r.groupColor && GROUP_COLOR_KEYS.includes(r.groupColor) ? r.groupColor : undefined,
  'data-load-ms': r.loadMs != null && Number.isFinite(r.loadMs) && r.loadMs >= 0 ? String(Math.round(r.loadMs)) : undefined,
  'data-errors': r.errors != null && r.errors > 0 ? String(r.errors) : undefined,
});

/** The first of a mod's groups (in the order the player keeps them) that has a colour. */
export const firstGroupColor = (groups: readonly string[] | undefined, colors: Record<string, string> | undefined): string | null => {
  for (const g of groups ?? []) {
    const c = colors?.[g];
    if (c && GROUP_COLOR_KEYS.includes(c)) return c;
  }
  return null;
};

export interface GroupHeadAttrInput {
  open: boolean;
  selected?: boolean;
  /** The Studio's own "PZ Mod Studio" group. */
  locked?: boolean;
  hidden?: boolean;
  onCount: number;
  total: number;
  color?: string | null;
}

/** The attributes of a group heading (.pz-group-head). */
export const groupHeadAttrs = (g: GroupHeadAttrInput): Attrs => ({
  'data-open': g.open ? 'true' : 'false',
  'data-selected': flag(g.selected),
  'data-locked': flag(g.locked),
  'data-hidden': flag(g.hidden),
  'data-on-count': String(g.onCount),
  'data-total': String(g.total),
  'data-color': g.color && GROUP_COLOR_KEYS.includes(g.color) ? g.color : undefined,
});

/** A finding's whose-move word for a kit: act | optional | nothing | fixed. */
export type FindingState = 'act' | 'optional' | 'nothing' | 'fixed';
const FINDING_STATE: Record<IssueState, FindingState> = { act: 'act', recommended: 'optional', info: 'nothing', handled: 'fixed' };
export type FindingSeverity = 'info' | 'warn' | 'error';

/** The attributes of a Diagnostics finding card: its worst severity and whose move it is. */
export const findingAttrs = (issues: readonly Pick<HealthIssue, 'severity'>[], state: IssueState): Attrs => ({
  'data-severity': issues.some((i) => i.severity === 'error') ? 'error' : issues.some((i) => i.severity === 'warning') ? 'warn' : 'info',
  'data-state': FINDING_STATE[state],
});

/** `data-busy` on a button while it does its work. */
export const busyAttr = (busy: boolean): Attrs => ({ 'data-busy': flag(busy) });

/** What <html> says of the app's own long work: Steam downloading, a long task running. */
export const appBusyAttrs = (o: { downloading: boolean; task: string | null }): Attrs => ({
  'data-downloading': flag(o.downloading),
  'data-busy-task': o.task && /^[a-z][a-z0-9_-]*$/.test(o.task) ? o.task : undefined,
});

/** Puts (or takes off) attributes on an element, touching only what changed. */
export const setAttrs = (el: HTMLElement, attrs: Attrs) => {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined) {
      if (el.hasAttribute(k)) el.removeAttribute(k);
    } else if (el.getAttribute(k) !== v) el.setAttribute(k, v);
  }
};
