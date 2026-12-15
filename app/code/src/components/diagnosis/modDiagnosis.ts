import type { CommunityRegistry, WorkshopRequiredItem } from '../../types';
import { frontWin, type WinsState } from '../../utils/windows';

/** The mod a diagnosis is about: one installed mod, or a Workshop item (installed or not). */
export type DiagTarget = { kind: 'mod'; id: string } | { kind: 'workshop'; id: string };

export const targetKey = (t: DiagTarget) => `${t.kind === 'mod' ? 'mod' : 'ws'}:${t.id}`;
export const parseTarget = (key: string): DiagTarget | null => {
  const m = /^(mod|ws):(.+)$/.exec(key);
  return m ? { kind: m[1] === 'mod' ? 'mod' : 'workshop', id: m[2] } : null;
};

/** A mod in view: the front window's (a mod or a Workshop page), else the Mod List's selection. */
export type ModFocus = DiagTarget & { name: string };

export const focusOf = (wins: WinsState, screen: ModFocus | null): ModFocus | null => {
  const front = frontWin(wins);
  if (front?.kind === 'mod') return { kind: 'mod', id: front.target, name: front.title };
  if (front?.kind === 'workshop') return { kind: 'workshop', id: front.target, name: front.title };
  // A diagnosis in front is about a mod: the button stays on it.
  if (front?.kind === 'diagnosis') {
    const t = parseTarget(front.target);
    if (t) return { ...t, name: front.title };
  }
  return screen;
};

/** The top bar's button: this mod's diagnosis when one is in view, else the Diagnostics screen. */
export const diagnosisButton = (focus: ModFocus | null): { mode: 'mod'; target: DiagTarget; name: string } | { mode: 'all' } =>
  focus ? { mode: 'mod', target: { kind: focus.kind, id: focus.id } as DiagTarget, name: focus.name } : { mode: 'all' };

// ---------------------------------------------------------------------------------------------
// Before installing: "can it work in my profile?"
// ---------------------------------------------------------------------------------------------

export type Certainty = 'known' | 'likely' | 'unknown';
export type Tone = 'good' | 'warn' | 'bad' | 'info';
export interface Point {
  /** modDiagnosis.before.<key>. */
  key: string;
  tone: Tone;
  certainty: Certainty;
  params?: Record<string, string>;
}
export type Overall = 'no' | 'maybe' | 'nothing_against';

export interface BeforeInput {
  builds: string[];
  /** Unix seconds. */
  timeUpdated: number | null;
  required: WorkshopRequiredItem[];
  /** Workshop item -> mod ids installed from it. */
  installedByItem: Map<string, string[]>;
  profileName: string | null;
  profileMembers: Set<string>;
  /** "42.21.1". */
  installedBuild: string | null;
  /** When Steam last updated the game ("2026-11-20"). */
  gameUpdated: string | null;
  registries: CommunityRegistry[];
  /** What its description says about multiplayer; undefined while unread. */
  mp: { declared: 'sp_only' | 'mp_ok'; quote: string } | null | undefined;
  nameOf: (modId: string) => string;
}

const day = (secs: number) => new Date(secs * 1000).toISOString().slice(0, 10);
const indexCertainty = (status?: string | null): Certainty => (status === 'verified' ? 'known' : 'likely');

/** Each thing that can be said before installing, how sure it is, and the overall answer (never a plain yes). */
export const beforeInstall = (x: BeforeInput): { overall: Overall; points: Point[] } => {
  const points: Point[] = [];
  const major = x.installedBuild?.match(/^\d+/)?.[0] ?? null;
  const profile = x.profileName ?? '';

  // The build its author tagged.
  if (!major) points.push({ key: 'buildNoGame', tone: 'info', certainty: 'unknown' });
  else if (x.builds.length === 0) points.push({ key: 'buildUntagged', tone: 'info', certainty: 'unknown', params: { build: major } });
  else if (x.builds.includes(major)) points.push({ key: 'buildTagged', tone: 'good', certainty: 'likely', params: { build: major } });
  else points.push({ key: 'buildOther', tone: 'bad', certainty: 'likely', params: { builds: x.builds.map((b) => `B${b}`).join(', '), build: major } });

  // Its last update against the game's.
  if (x.timeUpdated && x.gameUpdated) {
    const updated = day(x.timeUpdated);
    points.push(updated >= x.gameUpdated
      ? { key: 'updatedAfter', tone: 'good', certainty: 'likely', params: { date: updated, game: x.gameUpdated } }
      : { key: 'updatedBefore', tone: 'warn', certainty: 'likely', params: { date: updated, game: x.gameUpdated } });
  } else points.push({ key: 'updatedUnknown', tone: 'info', certainty: 'unknown' });

  // What it requires, and whether the profile has it.
  if (x.required.length === 0) points.push({ key: 'reqNone', tone: 'good', certainty: 'known' });
  for (const r of x.required) {
    const mods = x.installedByItem.get(r.workshop_id) ?? [];
    const title = r.title || r.workshop_id;
    if (mods.length === 0) points.push({ key: 'reqMissing', tone: 'warn', certainty: 'known', params: { title } });
    else if (x.profileName && !mods.some((m) => x.profileMembers.has(m))) points.push({ key: 'reqNotInProfile', tone: 'warn', certainty: 'known', params: { title, profile } });
    else points.push({ key: 'reqHave', tone: 'good', certainty: 'known', params: { title } });
  }

  // The Studio's index.
  if (x.registries.length === 0) points.push({ key: 'indexNone', tone: 'info', certainty: 'unknown' });
  let indexSaid = false;
  for (const r of x.registries) {
    if (major && r.builds.length > 0 && !r.builds.includes(major)) {
      indexSaid = true;
      points.push({ key: 'indexBuilds', tone: 'bad', certainty: 'likely', params: { builds: r.builds.join(', '), build: major } });
    }
    for (const rel of r.incompatible) {
      if (!x.profileMembers.has(rel.id)) continue;
      indexSaid = true;
      points.push({ key: 'indexConflict', tone: 'bad', certainty: indexCertainty(rel.status), params: { name: x.nameOf(rel.id), profile } });
    }
    for (const issue of r.issues) {
      indexSaid = true;
      points.push({ key: issue.fix.kind === 'none' ? 'indexIssue' : 'indexIssueFixed', tone: issue.fix.kind === 'none' ? 'warn' : 'info', certainty: indexCertainty(issue.status), params: { title: issue.title, build: issue.build ?? '' } });
    }
    if (r.successor) {
      indexSaid = true;
      points.push({ key: 'indexSuccessor', tone: 'info', certainty: 'known', params: { name: x.nameOf(r.successor.id) } });
    }
  }
  if (x.registries.length > 0 && !indexSaid) points.push({ key: 'indexClean', tone: 'good', certainty: 'known' });

  // Multiplayer, in the author's words.
  if (x.mp === null) points.push({ key: 'mpSilent', tone: 'info', certainty: 'unknown' });
  else if (x.mp?.declared === 'sp_only') points.push({ key: 'mpSpOnly', tone: 'warn', certainty: 'known', params: { quote: x.mp.quote } });
  else if (x.mp?.declared === 'mp_ok') points.push({ key: 'mpOk', tone: 'good', certainty: 'known', params: { quote: x.mp.quote } });

  const overall: Overall = points.some((p) => p.tone === 'bad') ? 'no' : points.some((p) => p.tone === 'warn') ? 'maybe' : 'nothing_against';
  return { overall, points };
};
