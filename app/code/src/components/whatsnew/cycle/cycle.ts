import type { BrainInsight, KeptVersion, UpdatedItem } from '../../../types';
import type { Cycle, CycleStep, CycleView, ReadyDelta, StepState } from './cycleApi';

/** How a step is shown: its stamp word (a key under whatsNew.cycle.stamp) and its tone. */
export type Tone = 'ok' | 'now' | 'wait' | 'off' | 'warn' | 'skip';
export const stepLook = (s: Pick<CycleStep, 'state'>): { stamp: string; tone: Tone } => {
  const map: Record<StepState, { stamp: string; tone: Tone }> = {
    done: { stamp: 'done', tone: 'ok' },
    current: { stamp: 'now', tone: 'now' },
    waiting: { stamp: 'waiting', tone: 'wait' },
    todo: { stamp: 'todo', tone: 'off' },
    blocked: { stamp: 'blocked', tone: 'warn' },
    unknown: { stamp: 'unknown', tone: 'off' },
    skipped: { stamp: 'skipped', tone: 'skip' },
  };
  return map[s.state] ?? map.unknown;
};

/** The recommended steps (all of them outside a pre-release) and the optional "try it" ones. */
export const groups = (c: Pick<Cycle, 'steps'>): { protect: CycleStep[]; tryIt: CycleStep[] } => ({
  protect: c.steps.filter((s) => !s.optional),
  tryIt: c.steps.filter((s) => s.optional),
});

/** "3 of 3" for the Hub and the card's head: recommended steps only; a skipped one is not pending. */
export const progress = (c: Cycle): { done: number; total: number } => {
  const { protect } = groups(c);
  return { done: protect.filter((s) => s.state === 'done' || s.state === 'skipped').length, total: protect.length };
};

/** A step the player may still skip (one done or skipped already offers nothing, or Undo). */
export const canSkip = (s: Pick<CycleStep, 'state'>): boolean => s.state !== 'done' && s.state !== 'skipped';

/** The mark that skips a step. */
export const skipMark = (id: string) => `skip:${id}`;

/** The steps skipped under a cycle or event key. */
export const skippedIn = (marks: Record<string, string[]> | undefined, key: string): string[] =>
  (marks?.[key] ?? []).filter((m) => m.startsWith('skip:')).map((m) => m.slice(5));

/** A mod update's own key, so its skips stay with that update and not the next one. */
export const modEventKey = (item: Pick<UpdatedItem, 'workshop_id' | 'latest_time' | 'installed_time'>): string =>
  `mod:${item.workshop_id}:${item.latest_time ?? item.installed_time ?? 0}`;

/** The step the primary button is for. */
export const currentStep = (c: Cycle): CycleStep | null => c.steps.find((s) => s.id === c.current) ?? null;

export type Advice = 'keep_frozen' | 'freeze_now' | 'move_on' | 'move_on_careful' | 'unknown';

/**
 * Once a pre-release is stable: stay on the frozen build while mods are not ready, freeze now if
 * Steam has not updated yet, else move on. `notReady` null: readiness was never read for it.
 */
export const advise = (notReady: number | null, hasFrozenOlder: boolean, updated: boolean): Advice => {
  if (notReady == null) return 'unknown';
  if (notReady === 0) return 'move_on';
  if (hasFrozenOlder) return 'keep_frozen';
  return updated ? 'move_on_careful' : 'freeze_now';
};

/** Mods not ready for the build, from the last readiness reading for it; null when never read. */
export const notReadyFor = (r: ReadyDelta | null, version: string | null): number | null => {
  if (!r || !version || !version.startsWith(r.target)) return null;
  return Math.max(0, r.total - r.now);
};

const mm = (v: string | null | undefined): number | null => {
  const m = (v ?? '').match(/^(\d+)\.(\d+)/);
  return m ? Number(m[1]) * 1000 + Number(m[2]) : null;
};

/** The advice for a stable cycle, from the view. */
export const adviceFor = (v: CycleView, c: Cycle): Advice => {
  const target = mm(c.version);
  const installed = mm(v.facts.installed_version);
  const updated = target != null && installed != null && installed >= target;
  const frozenOlder = v.facts.frozen.some((f) => (f.branch === 'public' || f.branch === 'stable') && target != null && (mm(f.version) ?? 0) < target);
  return advise(notReadyFor(v.readiness, c.version), frozenOlder, updated);
};

/**
 * One line for the Hub: the newest cycle and how far it got. `ready`: a pre-release whose
 * protective steps are all done or skipped: "ready for when it becomes stable", nothing pushed.
 */
export const hubLine = (v: CycleView | null): { cycle: Cycle; done: number; total: number; ready: boolean } | null => {
  const c = v?.cycles[0];
  return c ? { cycle: c, ...progress(c), ready: c.kind === 'pre_release' && c.done } : null;
};

export const cycleLine = (c: Cycle): { state: 'todo' | 'ready' | 'done'; done: number; total: number } => ({
  state: !c.done ? 'todo' : c.kind === 'pre_release' ? 'ready' : 'done',
  ...progress(c),
});

export const isStepCycle = (c: Pick<Cycle, 'kind' | 'done'>): boolean => c.kind !== 'pre_release' && !c.done;

/** Cycles that still push a recommended step (the Diagnostics badge). */
export const openCount = (v: CycleView | null): number => (v?.cycles ?? []).filter(isStepCycle).length;

/** Cycles not told yet (for the tray): their keys, minus the ones already told. */
export const unseenCycles = (v: CycleView | null, told: string[]): Cycle[] => (v?.cycles ?? []).filter((c) => !told.includes(c.key));

/** The mod update brings a folder for the build being prepared ("Viewpoint already ships 42.24"). */
export const shipsFor = (item: Pick<UpdatedItem, 'mod_ids'>, r: ReadyDelta | null): string | null =>
  r && item.mod_ids.some((id) => r.ships.includes(id)) ? r.target : null;

export type ModStepId = 'new' | 'protect' | 'review' | 'decide' | 'learn' | 'clean';
export interface ModStep {
  id: ModStepId;
  state: StepState;
  reason?: string;
}

/** Kept versions of the item's mods other than the one installed, newest first. */
export const earlierKept = (item: Pick<UpdatedItem, 'mod_ids'>, kept: KeptVersion[]): KeptVersion[] =>
  kept.filter((k) => item.mod_ids.includes(k.mod_id) && !k.current).sort((a, b) => b.kept_at.localeCompare(a.kept_at));

/** Kept versions that may go: not installed, not in use, not kept by hand, not the newest earlier one. */
export const keptToClean = (item: Pick<UpdatedItem, 'mod_ids'>, kept: KeptVersion[]): KeptVersion[] => {
  const head = (k: KeptVersion) => k.path.split('::')[0];
  const protectedHeads = new Set(kept.filter(k => k.in_use || k.current || k.kind === 'kept').map(head));
  const candidates = new Map<string, KeptVersion>();
  const latest = new Set<string>();
  for (const k of earlierKept(item, kept)) {
    const key = head(k);
    if (k.in_use || k.kind === 'kept') continue;
    if (!latest.has(k.mod_id)) protectedHeads.add(key);
    latest.add(k.mod_id);
    candidates.set(key, k);
  }
  return [...candidates.values()].filter(k => !protectedHeads.has(head(k)));
};

/**
 * A mod update through the same stages as a game update: something new, protect (the version
 * before kept), review (notes read), decide (new one or back), learn (the Doctor's word after a
 * session), clean.
 */
export const modStages = (
  item: Pick<UpdatedItem, 'mod_ids' | 'pending' | 'installed_time'>,
  kept: KeptVersion[],
  seen: boolean,
  lastPlayed: number | null,
  insights: BrainInsight[],
  skipped: string[] = [],
): ModStep[] => {
  const before = earlierKept(item, kept);
  const keptNow = kept.some((k) => item.mod_ids.includes(k.mod_id) && k.current);
  const inUse = before.some((k) => k.in_use);
  const protect: ModStep = item.pending
    ? { id: 'protect', state: keptNow ? 'done' : 'todo' }
    : before.length > 0
      ? { id: 'protect', state: 'done' }
      : { id: 'protect', state: 'blocked', reason: 'too_late' };
  const review: ModStep = { id: 'review', state: seen ? 'done' : 'todo' };
  const played = !item.pending && !!lastPlayed && !!item.installed_time && lastPlayed > item.installed_time;
  const decide: ModStep = inUse ? { id: 'decide', state: 'done', reason: 'went_back' } : played || (seen && !item.pending) ? { id: 'decide', state: 'done', reason: 'new_one' } : { id: 'decide', state: 'todo' };
  const onset = insights.find((i) => i.code === 'error_onset' && item.mod_ids.includes(i.mod_id) && (i.onset?.first_bad ?? 0) >= (item.installed_time ?? Infinity));
  const learn: ModStep = onset ? { id: 'learn', state: 'blocked', reason: 'error_began' } : played ? { id: 'learn', state: 'done' } : { id: 'learn', state: 'waiting', reason: 'play_once' };
  const clean: ModStep = { id: 'clean', state: keptToClean(item, kept).length > 0 ? 'todo' : 'done' };
  const steps: ModStep[] = [{ id: 'new', state: 'done' }, protect, review, decide, learn, clean];
  for (const s of steps) if (s.state !== 'done' && skipped.includes(s.id)) Object.assign(s, { state: 'skipped', reason: undefined });
  const first = steps.find((s) => s.state === 'todo');
  if (first) first.state = 'current';
  return steps;
};
