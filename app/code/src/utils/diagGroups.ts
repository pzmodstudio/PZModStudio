import type { CatalogModSummary, HealthIssue, IssueState } from '../types';
import { issueStateOf } from './issueState';
import { inDoFirstOrder } from './healthVerdict';

export type DiagGroup = 'doNow' | 'yourCall' | 'goodToKnow' | 'handled';
export const GROUP_ORDER: DiagGroup[] = ['doNow', 'yourCall', 'goodToKnow', 'handled'];
export const GROUP_OF_STATE: Record<IssueState, DiagGroup> = { act: 'doNow', recommended: 'yourCall', info: 'goodToKnow', handled: 'handled' };
export const STATE_OF_GROUP: Record<DiagGroup, IssueState> = { doNow: 'act', yourCall: 'recommended', goodToKnow: 'info', handled: 'handled' };

export interface WaitCard {
  modId: string;
  name: string;
  min: string;
  max: string;
  build: string;
  culprit: HealthIssue;
  dependents: HealthIssue[];
  staleCopy: boolean;
}

export const freezeNoticeKey = (profile: string | null, folder: string, wait: WaitCard, version: string): string =>
  'pzms:hideFrozen:' + JSON.stringify([folder, profile, wait.modId, wait.build, wait.min, wait.max, version]);

export const alternateWorkshopCopy = (wait: WaitCard, catalog: CatalogModSummary[]): CatalogModSummary | undefined => {
  const local = catalog.find((m) => m.id === wait.modId && !m.shadowed_by && m.source.kind === 'local');
  if (local?.loadability.status !== 'outside_version_range') return;
  return catalog.find((m) => m.id === wait.modId && m.source.kind === 'workshop' && m.shadowed_by && m.loadability.status === 'loadable');
};

const minor = (v: string | null | undefined): number | null => {
  const m = (v ?? '').match(/^(\d+)\.(\d+)/);
  return m ? Number(m[1]) * 1000 + Number(m[2]) : null;
};

export const buildAllowed = (build: string | null | undefined, min: string, max: string): boolean => {
  const b = minor(build);
  if (b == null) return true;
  const lo = minor(min);
  const hi = minor(max);
  return (lo == null || b >= lo) && (hi == null || b <= hi);
};

export const frozenToPlay = <F extends { version: string; frozen_at: number }>(wait: Pick<WaitCard, 'min' | 'max'>, frozen: F[]): F | undefined =>
  frozen.filter((f) => minor(f.version) != null && buildAllowed(f.version, wait.min, wait.max)).sort((a, b) => b.frozen_at - a.frozen_at)[0];

const waitsOnAuthor = (i: HealthIssue): boolean => {
  if (i.code !== 'outside_version_range' || !i.mod_id || i.params?.variant === 'newer') return false;
  const build = minor(i.params?.build);
  const max = minor(i.params?.max);
  return build != null && max != null && build > max;
};

export const waitingForAuthor = (issues: HealthIssue[]): WaitCard[] =>
  issues.filter(waitsOnAuthor).flatMap((culprit) => {
    const said = culprit.params?.mod ?? '';
    const dependents = issues.filter((i) => i.code === 'dependency_unavailable' && i.params?.variant === 'cannot_load' && (i.params?.culprit === said || (!said && i.related.includes(culprit.mod_id!))));
    if (dependents.length === 0) return [];
    const p = culprit.params ?? {};
    const staleCopy = issues.some((i) => i.code === 'workshop_copy_stale' && i.mod_id === culprit.mod_id);
    return [{ modId: culprit.mod_id!, name: p.mod?.replace(/\s*\([^)]*\)\s*$/, '') || culprit.mod_id!, min: p.min ?? '', max: p.max ?? '', build: p.build ?? '', culprit, dependents, staleCopy }];
  });

export const withoutWaiting = (issues: HealthIssue[], waits: WaitCard[]): HealthIssue[] => {
  const out = new Set<HealthIssue>(waits.flatMap((w) => [w.culprit, ...w.dependents]));
  return out.size === 0 ? issues : issues.filter((i) => !out.has(i));
};

export interface DiagGroups {
  groups: Record<DiagGroup, HealthIssue[]>;
  waits: WaitCard[];
  shown: HealthIssue[];
}

export const diagGroups = (issues: HealthIssue[]): DiagGroups => {
  const waits = waitingForAuthor(issues);
  const shown = withoutWaiting(issues, waits);
  const groups: Record<DiagGroup, HealthIssue[]> = { doNow: [], yourCall: [], goodToKnow: [], handled: [] };
  shown.forEach((i) => groups[GROUP_OF_STATE[issueStateOf(i)]].push(i));
  for (const g of GROUP_ORDER) groups[g] = inDoFirstOrder(groups[g]);
  return { groups, waits: waits.filter(w => !shown.some(i => i.mod_id === w.modId && i.params?.variant === 'server_range')), shown };
};

export const groupCount = (d: DiagGroups, g: DiagGroup): number => d.groups[g].length + (g === 'goodToKnow' ? d.waits.length : 0);

export const todoCount = (issues: HealthIssue[]): number => {
  const d = diagGroups(issues);
  return groupCount(d, 'doNow') + groupCount(d, 'yourCall');
};

export const foldedByDefault = (g: DiagGroup, dev = false): boolean => !dev && g !== 'doNow';

export const groupFolded = (stored: Readonly<Record<string, boolean>>, key: string, g: DiagGroup, dev = false): boolean => stored[key] ?? foldedByDefault(g, dev);

export const foldForced = (simple: boolean, simpleCalls: boolean, g: DiagGroup): boolean => simple && simpleCalls && g === 'yourCall';

export const foldToggled = (stored: Readonly<Record<string, boolean>>, key: string, g: DiagGroup, dev: boolean, forced: boolean): Record<string, boolean> | null =>
  forced ? null : { ...stored, [key]: !groupFolded(stored, key, g, dev) };
