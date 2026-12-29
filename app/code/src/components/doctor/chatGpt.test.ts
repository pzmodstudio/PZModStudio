import { it, expect } from 'vitest';
import { gptError, gptWords, summaryForGpt } from './chatGpt';
import type { HealthReport } from '../../types';

const report = { game_version:'42.23', active_count: 4, issues: [
  { code: 'api_missing', state:'recommended', mod_id:'personal', message:'private log' },
  { code: 'api_missing', state:'recommended', mod_id:'personal', message:'private log' },
  { code: 'not_relevant', state:'handled' },
  { code: 'C:/path', state:'act' },
] } as HealthReport;

it.each(Object.keys(gptWords))('limits the optional summary to counts and codes in %s', lang => {
  const words = gptWords[lang];
  expect(words).toHaveLength(43);
  const summary = summaryForGpt(report, words);
  expect(summary).toContain('api_missing × 2');
  expect(summary).not.toMatch(/personal|private|path|not_relevant/);
  expect(summaryForGpt({...report,partial:true}, words)).toBe('');
  expect(summaryForGpt({...report,incomplete:['api_lint']}, words)).toContain(words[27]);
  expect(summaryForGpt({...report,incomplete:['other']}, words)).toContain(words[32]);
  expect(summary).not.toContain(words[27]);
  expect(gptError('secret message',words)).not.toContain('secret message');
  expect(gptError('limit',words)).toBe(words[17]);
});
