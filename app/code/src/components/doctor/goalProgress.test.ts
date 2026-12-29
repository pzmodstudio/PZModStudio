import { expect, it } from 'vitest';
import { goalBook, goalCheck, restoreGoal } from './goalProgress';
import { WIKI_LANGS } from '../../wiki/wikiPages';
import type { HealthReport, ModInfo } from '../../types';

it.each(WIKI_LANGS)('keeps seven usable procedures in %s', language => {
  const book = goalBook(language);
  expect(book.labels).toHaveLength(11);
  expect(book.goals).toHaveLength(7);
  for (const g of book.goals) {
    expect(g.steps).toHaveLength(3);
    expect(g.steps.every(s => s.trim().length > 0)).toBe(true);
    expect(g.link).toBeTruthy();
  }
});

const report = { game_version: '42.23', issues: [], judged: {build: {kind: 'steam', branch: 'public', version: '42.23'}} } as unknown as HealthReport;
const first = { goal: 0, step: 1, after: 100, signature: '' };
const p = { ...first, signature: goalCheck(first, [], report, 101, false).signature };

it('rejects old, partial, incomplete, unavailable and blocking checks', () => {
  expect(goalCheck(p, [], report, 101, false).ready).toBe(true);
  expect(goalCheck(p, [], report, 100, false).ready).toBe(false);
  expect(goalCheck(p, [], report, 101, true).ready).toBe(false);
  for (const r of [null, { ...report, partial: true }, { ...report, incomplete: ['api_lint'] }, { ...report, issues: [{ severity: 'error' }] } as HealthReport]) {
    expect(goalCheck(p, [], r, 101, false).ready).toBe(false);
  }
});

it('resumes per saved state and makes changes require a new review', () => {
  const saved = { ...p, step: 3 };
  expect(restoreGoal(JSON.stringify(saved))).toEqual(saved);
  expect(restoreGoal('{')).toBeNull();
  expect(restoreGoal(JSON.stringify({...p,goal:7}))).toBeNull();
  expect(goalCheck(saved, [], report, 102, false).step).toBe(3);
  expect(goalCheck(saved, [{enabled:true,mod_id:'A'} as ModInfo], report, 102, false).step).toBe(1);
  expect(goalCheck(saved, [], {...report, game_version:'42.24'}, 102, false).step).toBe(1);
  expect(goalCheck(saved, [], {...report, judged:undefined}, 102, false).stable).toBe(false);
});
