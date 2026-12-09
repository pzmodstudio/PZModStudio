import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { JudgedBuild, JudgeOption, foreignNotice, judgeOptionLabel, judgedNote, judgedShown } from './judged';

const t = ((key: string, o?: Record<string, unknown>) => `${key}${o ? JSON.stringify(o) : ''}`) as unknown as TFunction;
const opt = (key: string, kind: JudgeOption['kind'], version: string, branch: string, plays: boolean): JudgeOption => ({ key, kind, version, branch, dir: key, plays });
const frozen = opt('frozen:D:/B/42.22.2', 'frozen', '42.22.2', 'public', true);
const steamPre = opt('steam', 'steam', '42.23', 'pre-release', false);
const judged = (build: JudgeOption, why: JudgedBuild['why'] = 'default', foreign: string[] = []): JudgedBuild => ({ data: 'normal', build, why, options: [frozen, steamPre], steam_foreign: foreign });

describe('which build Diagnostics checks', () => {
  it('names the frozen stable and the pre-release by what they are', () => {
    expect(judgeOptionLabel(frozen, t)).toBe('judge.option.frozen.stable{"version":"42.22.2"}');
    expect(judgeOptionLabel(steamPre, t)).toBe('judge.option.steam.pre{"version":"42.23"}');
    expect(judgeOptionLabel(opt('steam', 'steam', '41.78.16', 'legacy41', true), t)).toBe('judge.option.steam.other{"version":"41.78.16","branch":"legacy41"}');
  });
  it('shows only when there is something to tell', () => {
    expect(judgedShown(null)).toBe(false);
    expect(judgedShown({ data: 'normal', build: opt('steam', 'steam', '42.22', 'public', true), why: 'default', options: [opt('steam', 'steam', '42.22', 'public', true)], steam_foreign: [] })).toBe(false);
    expect(judgedShown(judged(frozen))).toBe(true);
  });
  it('says a preview copies nothing, and nothing when the folder plays it', () => {
    expect(judgedNote(judged(frozen), t)).toBeNull();
    expect(judgedNote(judged(steamPre, 'chosen'), t)).toContain('judge.preview');
    expect(judgedNote(judged(steamPre, 'no_stable'), t)).toContain('judge.noStable');
  });
  it('lists the files Steam does not ship in one line', () => {
    expect(foreignNotice([], t)).toBeNull();
    expect(foreignNotice(['zbNative.dll', 'zombie/ (3 .class)'], t)).toBe('judge.foreign{"files":"zbNative.dll, zombie/ (3 .class)"}');
  });
});
