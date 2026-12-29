import type { Feedback, FeedbackTarget } from '../../services/doctorMemory';

export interface Played {
  session: string;
  build: string;
  versions: Record<string, string>;
}

export interface Evidence {
  played: Played;
  records: Feedback[];
}

export function scoped(base: FeedbackTarget, played: Played): FeedbackTarget {
  const version = played.versions[base.mod_id] ?? '';
  return { ...base, key: JSON.stringify(['play', played.session, base.code]), extra: {
    ...base.extra, session: played.session, build: played.build, version, viewpoint: played.versions.Viewpoint ?? ''
  } };
}

export function observations(rows: Feedback[]) {
  const byPlay = new Map<string, Feedback>();
  for (const f of rows) {
    const { target: t } = f;
    if (t.kind !== 'observation' || !t.extra?.session || !t.extra.build || !t.key?.startsWith('["play",')) continue;
    const id = JSON.stringify([t.mod_id, t.code, t.extra.session]);
    if (f.answer) byPlay.set(id, f);
    else byPlay.delete(id);
  }
  return [...byPlay.values()].sort((a, b) => b.at - a.at);
}

const known = (v?: string) => !!v && !v.startsWith('files of ') && v !== 'unknown';
const comparable = (a?: string, b?: string) => known(a) && known(b) && a === b;

export function impact(e: Evidence, base: FeedbackTarget) {
  const current = scoped(base, e.played);
  const x = current.extra!;
  const history = e.records.filter(f => f.target.mod_id === base.mod_id && f.target.code === base.code);
  const same = history.filter(f => {
    const y = f.target.extra!;
    return y.session === x.session || (x.build === y.build && comparable(x.version, y.version)
      && (base.mod_id === 'Viewpoint' || comparable(x.viewpoint, y.viewpoint)));
  }).filter(f => f.answer !== 'unsure');
  const yes = same.filter(f => f.answer === 'yes').length;
  const no = same.length - yes;
  const rank = same[0]?.answer === 'yes' ? 1 : same.length >= 2 && same.slice(0, 2).every(f => f.answer === 'no') ? -1 : 0;
  const earlier = history.find(f => f.target.extra!.session !== x.session && f.answer !== 'unsure');
  const old = earlier?.target.extra;
  const changed = earlier?.answer === 'yes' && old && known(old.version) && known(x.version) && old.version !== x.version;
  return { current, history, yes, no, rank, previous: changed ? old.version : '' };
}

export function followups(e: Evidence, visible: FeedbackTarget[]) {
  const seen = new Set(visible.map(t => JSON.stringify([t.mod_id, t.code])));
  const result: FeedbackTarget[] = [];
  for (const { target: t } of e.records) {
    const key = JSON.stringify([t.mod_id, t.code]);
    if (seen.has(key) || !t.mod_id || !Object.prototype.hasOwnProperty.call(e.played.versions, t.mod_id)) continue;
    seen.add(key);
    const resultForMod = impact(e, t);
    if (resultForMod.previous) result.push(resultForMod.current);
  }
  return result;
}

export function priority<T>(cards: T[], score: (card: T) => number) {
  return [...cards].sort((a, b) => score(b) - score(a));
}
