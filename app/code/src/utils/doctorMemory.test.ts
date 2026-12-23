import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { awayIsReal, awayText, diaryLines, journalText, latestDiary, lessonText } from './doctorMemory';
import { targetId, type AwayLine, type DiaryView, type JournalEntry, type Lesson } from '../services/doctorMemory';

const t = ((key: string, v?: Record<string, unknown>) => `${key}${v ? ` ${JSON.stringify(v)}` : ''}`) as unknown as TFunction;
const name = (id: string) => `<${id}>`;
const title = (l: { title: string }) => l.title;

const lesson = (over: Partial<Lesson>): Lesson => ({
  id: 'error|A|k', kind: 'error', mod_id: 'A', since: 1_700_000_000, until: null, code: 'lua_error', title: 'Boom', key: 'k', params: {},
  action: '', verdict: 'fails', sessions: 6, bad: 5, confidence: 'sure', fixed_by: null, player: null, text: '', ...over,
});
const journal = (over: Partial<JournalEntry>): JournalEntry => ({
  id: 'j1', at: 1_700_100_000, lesson: 'error|A|k', mod_id: 'A', was: 'fails', now: 'stopped', was_confidence: 'likely', now_confidence: 'sure', sessions_was: 4, sessions_now: 8, ...over,
});

describe('doctorMemory texts', () => {
  it('words an error lesson by its confidence and says how it was fixed and what the player said', () => {
    expect(lessonText(lesson({}), name, title, t)).toContain('doctorMemory.lesson.error.fails.sure');
    expect(lessonText(lesson({ confidence: 'guess' }), name, title, t)).toContain('fails.guess');
    const fixed = lessonText(lesson({ fixed_by: 'move_before', player: 'yes' }), name, title, t);
    expect(fixed).toContain('doctorMemory.lesson.fixedBy');
    expect(fixed).toContain('doctorMemory.how.move_before');
    expect(fixed).toContain('doctorMemory.lesson.player.error.yes');
    expect(lessonText(lesson({ verdict: 'stopped', until: 1_700_500_000 }), name, title, t)).toContain('error.stopped.sure');
  });

  it('words a fix lesson: graded verdicts by confidence, the others one way, unknown actions as a fix', () => {
    expect(lessonText(lesson({ kind: 'fix', verdict: 'worked', action: 'disable_mod', confidence: 'likely' }), name, title, t)).toContain('lesson.fix.worked.likely');
    const waiting = lessonText(lesson({ kind: 'fix', verdict: 'waiting', action: 'weird_action' }), name, title, t);
    expect(waiting).toContain('lesson.fix.waiting.any');
    expect(waiting).toContain('doctorMemory.doing.other');
  });

  it('tells how the view changed, with the games in between', () => {
    const changed = journalText(journal({}), name, t);
    expect(changed).toContain('doctorMemory.journal.changed');
    expect(changed).toContain('"n":4');
    expect(journalText(journal({ sessions_now: 4 }), name, t)).toContain('changedNoGames');
    expect(journalText(journal({ was: '' }), name, t)).toContain('doctorMemory.journal.first');
  });

  it('keeps the player\'s edits and hides what the player deleted, newest first', () => {
    const view: DiaryView = {
      lessons: [lesson({ id: 'a', since: 10 }), lesson({ id: 'b', since: 20 }), lesson({ id: 'c', since: 30 })],
      journal: [journal({ id: 'j1' })],
      edits: { a: { text: 'My own words', deleted: false, at: 1 }, b: { deleted: true, at: 2 }, j1: { text: '  ', deleted: false, at: 3 } },
    };
    const { lessons, journal: js } = diaryLines(view, name, title, t);
    expect(lessons.map((l) => l.id)).toEqual(['c', 'a']);
    expect(lessons[1]).toMatchObject({ text: 'My own words', edited: true });
    expect(js[0].edited).toBe(false);
  });

  it('says something on return only when something real happened, two things at most', () => {
    const quiet: AwayLine = { since: 1, sessions: 3, went_badly: 0, new_errors: [], worked: [], not_worked: [], updated: 0, confidence: 'sure' };
    expect(awayIsReal(quiet)).toBe(false);
    expect(awayIsReal(null)).toBe(false);
    const busy: AwayLine = { ...quiet, went_badly: 1, new_errors: [{ mod_id: 'A', title: 'Boom', code: 'x', params: {} }], worked: ['B'], updated: 2, confidence: 'guess' };
    expect(awayIsReal(busy)).toBe(true);
    const text = awayText(busy, name, title, t);
    expect(text).toContain('newError.guess');
    expect(text).toContain('away.worked');
    expect(text).not.toContain('away.updated');
  });

  it('gives each judged thing one id, a fix by its time', () => {
    expect(targetId({ kind: 'card', code: 'c', mod_id: 'A', key: 'k' })).toBe('card|c|A|k|');
    expect(targetId({ kind: 'fix', code: 'c', mod_id: 'A', extra: { fix_at: '9' } })).toBe('fix|c|A||9');
  });
});

describe('the last diary entries', () => {
  const at = (id: string, when: number, kind: 'lesson' | 'journal') => ({ id, at: when, text: id, edited: false, kind });
  it('takes the newest of lessons and journal together', () => {
    const lines = { lessons: [at('L1', 50, 'lesson'), at('L2', 10, 'lesson')], journal: [at('J1', 40, 'journal'), at('J2', 30, 'journal'), at('J3', 5, 'journal')] };
    expect(latestDiary(lines, 3).map((l) => l.id)).toEqual(['L1', 'J1', 'J2']);
    expect(latestDiary({ lessons: [], journal: [] }, 3)).toEqual([]);
  });
});
