import type { TFunction } from 'i18next';
import type { AwayLine, DiaryEdit, DiaryView, FollowUp, JournalEntry, Lesson } from '../services/doctorMemory';
import { day } from './brain';

type Name = (id: string) => string;
type Title = (l: { code: string; params: Record<string, string>; title: string }) => string;

export interface DiaryLine {
  id: string;
  at: number;
  text: string;
  edited: boolean;
  kind: 'lesson' | 'journal';
}

const ACTIONS = new Set(['move_before', 'disable_mod', 'make_compatible_copy', 'enable_shim_patch']);
const act = (action: string) => (ACTIONS.has(action) ? action : 'other');
const how = (action: string, t: TFunction) => t(`doctorMemory.how.${act(action)}`);
export const doing = (action: string, mod: string, t: TFunction) => t(`doctorMemory.doing.${act(action)}`, { mod });
const sure = (c: string, t: TFunction) => t(`doctorMemory.confidence.${c || 'guess'}`);

export const lessonText = (l: Lesson, name: Name, title: Title, t: TFunction): string => {
  const mod = name(l.mod_id);
  const base = { mod, when: day(l.since), until: day(l.until ?? 0), what: title(l), bad: l.bad, of: l.sessions, doing: doing(l.action, mod, t) };
  const graded = l.verdict === 'worked' || l.verdict === 'not_worked';
  const main = l.kind === 'error'
    ? t(`doctorMemory.lesson.error.${l.verdict === 'stopped' ? 'stopped' : 'fails'}.${l.confidence}`, base)
    : t(`doctorMemory.lesson.fix.${l.verdict}.${graded ? l.confidence : 'any'}`, base);
  const fixed = l.kind === 'error' && l.fixed_by ? ` ${t('doctorMemory.lesson.fixedBy', { how: how(l.fixed_by, t) })}` : '';
  const player = l.player ? ` ${t(`doctorMemory.lesson.player.${l.kind}.${l.player}`)}` : '';
  return `${main}${fixed}${player}`;
};

export const journalText = (j: JournalEntry, name: Name, t: TFunction): string => {
  const n = Math.max(0, j.sessions_now - j.sessions_was);
  const args = {
    mod: name(j.mod_id),
    was: t(`doctorMemory.was.${j.was}`, { defaultValue: j.was }),
    now: t(`doctorMemory.now.${j.now}`, { defaultValue: j.now }),
    wasSure: sure(j.was_confidence, t),
    nowSure: sure(j.now_confidence, t),
    n,
  };
  if (!j.was) return t('doctorMemory.journal.first', args);
  return t(n > 0 ? 'doctorMemory.journal.changed' : 'doctorMemory.journal.changedNoGames', args);
};

export const diaryLines = (view: DiaryView, name: Name, title: Title, t: TFunction): { lessons: DiaryLine[]; journal: DiaryLine[] } => {
  const line = (id: string, at: number, text: string, kind: DiaryLine['kind']): DiaryLine | null => {
    const e: DiaryEdit | undefined = view.edits[id];
    if (e?.deleted) return null;
    const own = e?.text?.trim();
    return { id, at, text: own || text, edited: !!own, kind };
  };
  const keep = (x: DiaryLine | null): x is DiaryLine => !!x;
  const lessons = [...view.lessons].sort((a, b) => b.since - a.since).map((l) => line(l.id, l.since, lessonText(l, name, title, t), 'lesson')).filter(keep);
  const journal = [...view.journal].sort((a, b) => b.at - a.at).map((j) => line(j.id, j.at, journalText(j, name, t), 'journal')).filter(keep);
  return { lessons, journal };
};

export const followUpText = (f: FollowUp, name: Name, t: TFunction): string =>
  t('doctorMemory.followUp.ask', { doing: doing(f.fix.action, name(f.fix.mod_id), t), when: day(f.fix.at) });

export const followUpHint = (f: FollowUp, t: TFunction): string => {
  if (f.verdict === 'worked') return t('doctorMemory.followUp.hint.worked', { n: f.after });
  if (f.verdict === 'not_worked') return t('doctorMemory.followUp.hint.not_worked', { bad: f.after_bad, n: f.after });
  return t('doctorMemory.followUp.hint.unknown', { n: f.after });
};

export const awayIsReal = (a: AwayLine | null | undefined): a is AwayLine =>
  !!a && (a.went_badly > 0 || a.new_errors.length > 0 || a.worked.length > 0 || a.not_worked.length > 0 || a.updated > 0);

export const awayText = (a: AwayLine, name: Name, title: Title, t: TFunction): string => {
  const parts: string[] = [];
  const e = a.new_errors[0];
  if (e) parts.push(t(`doctorMemory.away.newError.${a.confidence}`, { mod: name(e.mod_id), what: title({ code: e.code, params: e.params, title: e.title }) }));
  else if (a.went_badly) parts.push(t('doctorMemory.away.wentBadly', { bad: a.went_badly, n: a.sessions }));
  if (a.worked.length) parts.push(t('doctorMemory.away.worked', { mod: name(a.worked[0]) }));
  if (a.not_worked.length) parts.push(t('doctorMemory.away.notWorked', { mod: name(a.not_worked[0]) }));
  if (a.updated) parts.push(t('doctorMemory.away.updated', { n: a.updated }));
  return t('doctorMemory.away.line', { when: day(a.since), what: parts.slice(0, 2).join('; ') });
};
