import { describe, expect, it } from 'vitest';
import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { draftWords } from './draftWords';
import { assistantDraft, authorFailure, cleanDraft } from './healthDraft';

const issue: HealthIssue = { code: 'compatible_copy', severity: 'info', state: 'handled', fixes: [], related: ['Example', 'Other'], mod_id: 'Example', message: '' };
const report: HealthReport = { active_count: 2, game_version: '42.23', issues: [issue], warnings: 0, errors: 0 };
const mods: ModInfo[] = [{ name: 'Demo', mod_id: 'Example', version: '1.2', workshop_id: '12345678', icon_path: 'private', enabled: true, dependencies: [], load_order_index: 0 }];

describe('editable diagnostic drafts', () => {
  it.each(['es', 'en', 'fr', 'pt-BR', 'de', 'ru', 'zh-CN'])('keeps handled work separate from suggested actions in %s', (lang) => {
    const words = draftWords(lang);
    const draft = assistantDraft(issue, report, mods, false, lang, 'status', 'evidence', 'detail', ['undo']);
    expect(draft).toContain(words.handled);
    expect(draft).toContain('Project Zomboid 42.23');
    expect(draft).toContain('status · evidence · compatible_copy');
    expect(draft).toContain('Demo · Example · v1.2 · Workshop 12345678');
    expect(draft.match(/Demo/g)).toHaveLength(1);
    expect(draft).toContain('Other');
    expect(draft).toContain(words.ask);
    expect(draft).not.toMatch(/undo$|private/);
    expect(draft).not.toContain(words.choices);
    if (lang !== 'en') expect(words.open).not.toBe(draftWords('en').open);
  });
  it('includes actions only for outstanding problems and distinguishes server context', () => {
    const make = (state: HealthIssue['state']) => assistantDraft({ ...issue, state }, report, [], true, 'en', '', '', 'detail', ['Change order']);
    expect(make('act')).toContain('Change order');
    expect(make('act')).toContain('Server');
    expect(make('info')).not.toContain('Change order');
    expect(make('info')).toContain(draftWords('en').info);
  });
  it('removes common personal and secret fields without changing relative filenames', () => {
    const result = cleanDraft('C:\\Users\\Sample User\\Zomboid\\file.lua\n/home/someone/mods/a\n/Users/UserName/docs\n\\\\machine\\share\\some.lua\nuser@example.org 76561190000000001 127.0.0.1:123\nPassword="my key"\nAuthorization: Bearer secret\nmedia/lua/client/Main.lua');
    expect(result).not.toMatch(/Sample User|someone|UserName|machine|share|@example|7656119|127\.0|my key|Bearer|secret/);
    expect(result).toContain('media/lua/client/Main.lua');
  });
  it('explains stale and identical comparisons without echoing backend paths', () => {
    expect(authorFailure('The original of A changed after the copy was made')).toBe('stale');
    expect(authorFailure('same as the original: nothing to suggest.')).toBe('identical');
    expect(authorFailure('C:\\Users\\someone')).toBe('unavailable');
  });
});
