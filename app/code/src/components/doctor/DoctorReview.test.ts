import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { suggestGroups } from '../../utils/doctorPick';
import type { DoctorCtx } from './doctorCard';
import { doctorUndo, undoLast, togglePreview, toggleDoctor } from './doctorActions';
import { modCard } from './doctorModCard';
import { createSuggestion, groupCheck, modFindings, SuggestedGroups } from './DoctorReview';
import { doctorReviewWords } from './doctorReviewWords';

const api = vi.hoisted(() => ({ invoke: vi.fn(), ask: vi.fn(), modMeta: vi.fn(), doctorTool: vi.fn(), brainModHistory: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: api.invoke }));
vi.mock('../common/ask', () => ({ ask: api.ask, inform: vi.fn() }));
vi.mock('../../services/tauri', () => ({ TauriService: api }));
vi.mock('../../services/changes', () => ({ noteChange: vi.fn() }));
vi.mock('../../theme/ui', () => ({ Button: ({ children }: { children: string }) => createElement('button', null, children) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (s: string) => s, i18n: { language: 'en' } }) }));

const mod = (id: string, name: string, dependencies: string[] = []): ModInfo => ({ mod_id: id, name, enabled: true, load_order_index: 0, dependencies });
const mods = Array.from({ length: 14 }, (_, i) => mod('vp' + i, 'Viewpoint demo ' + i));
const scope = { id: 'test', name: 'Test', dir: 'fixture' };
const ctx = {
  scope, nameOf: (id: string) => id,
  paths: { user_zomboid_dir: 'fixture' }, mods, modsNow: () => mods, refreshMeta: vi.fn(),
  t: (s: string) => s, meta: { groups: [], notes: {} },
} as unknown as DoctorCtx;

beforeEach(() => {
  vi.clearAllMocks();
  api.ask.mockResolvedValue(true);
  api.invoke.mockResolvedValue('copy');
  api.modMeta.mockResolvedValue({ groups: [], notes: {} });
});

describe('Doctor mod and group review', () => {
  it('distinguishes unreadable history from a successful history with no sessions', async () => {
    api.brainModHistory.mockResolvedValueOnce(null).mockResolvedValueOnce({ sessions: 0 });
    const missing = await modCard(ctx, mods[0]);
    const empty = await modCard(ctx, mods[0]);
    expect(missing.text).toContain(doctorReviewWords('en').unavailable);
    expect(empty.text).toContain('brain.history.none');
    expect(missing.modId).toBe('vp0');
  });

  it('keeps direct and related profile findings ordered by urgency', () => {
    const issue = (id: string, related: string[], severity: HealthIssue['severity']): HealthIssue => ({ code: id, message: '', mod_id: id, severity, fixes: [], related });
    const report: HealthReport = { game_version: '42.23', active_count: 3, errors: 2, warnings: 0, issues: [
      issue('a', [], 'info'), issue('b', ['a'], 'error'), issue('c', [], 'error'),
    ] };
    expect(modFindings(report, 'a').map((i) => i.code)).toEqual(['b', 'a']);
  });

  it('shows every suggested member before writing anything', () => {
    const html = renderToStaticMarkup(createElement(SuggestedGroups, {ctx, suggestions: suggestGroups(mods, new Set(), mods)}));
    expect(html.match(/type="checkbox"/g)).toHaveLength(14);
    expect(html).toContain('Viewpoint demo 13');
    expect(html).toContain('value="Viewpoint"');
    expect(api.doctorTool).not.toHaveBeenCalled();
  });

  it('writes only explicit selections with the edited name and can undo them', async () => {
    const ids = ['vp3', 'vp11'];
    expect(await createSuggestion(ctx, '  My fixes  ', ids)).toBe('done');
    expect(api.invoke).toHaveBeenCalledWith('doctor_annotation_cmd', { profile: 'test', label: 'My fixes', annotation: { kind: 'group', name: 'My fixes', ids } });
    expect(doctorUndo.last({ ...scope, id: 'other' })).toBeUndefined();
    api.ask.mockResolvedValueOnce(false);
    expect(await undoLast(ctx.t, scope, vi.fn())).toBeNull();
    api.invoke.mockRejectedValueOnce('plan_changed');
    await expect(undoLast(ctx.t, scope, vi.fn())).rejects.toThrow();
    expect(doctorUndo.last(scope)?.folder).toBe('copy');
    api.invoke.mockResolvedValueOnce('undo-copy').mockResolvedValueOnce(null);
    await undoLast(ctx.t, scope, vi.fn());
    expect(api.invoke).toHaveBeenCalledWith('undo_doctor_change_cmd', { profile: 'test', folder: 'copy' });
    expect(doctorUndo.last(scope)).toBeUndefined();
  });

  it('loads the previous profile entry after undo and ignores an older history response', async () => {
    const profile = { ...scope, id: 'reopened' };
    const last = { folder: 'latest', label: 'Last', metadata: true };
    const previous = { folder: 'previous', label: 'Previous', metadata: false };
    let finish!: (ticket: typeof last) => void;
    api.invoke.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(last);
    const late = doctorUndo.load(profile);
    await doctorUndo.load(profile);
    expect(doctorUndo.last(profile)).toEqual(last);
    api.invoke.mockResolvedValueOnce('backup').mockResolvedValueOnce(previous);
    await undoLast(ctx.t, profile, vi.fn());
    finish(last);
    await late;
    expect(doctorUndo.last(profile)).toEqual(previous);
    expect(doctorUndo.last(scope)).toBeUndefined();
    api.invoke.mockRejectedValueOnce('doctor_history_invalid');
    await expect(doctorUndo.load(profile)).rejects.toBeDefined();
    expect(doctorUndo.last(profile)).toBeUndefined();
  });

  it('includes dependants and does not record a cancelled toggle', async () => {
    const list = [mod('A','A'), mod('B','B',['A']), mod('C','C',['B'])];
    expect(togglePreview(list, 'A', false)?.ids).toEqual(['A','B','C']);
    expect(togglePreview(list, 'A', true)).toBeNull();
    api.ask.mockResolvedValueOnce(false);
    expect(await toggleDoctor(ctx.t, scope, list, 'A', false, vi.fn())).toBeNull();
    expect(api.invoke).not.toHaveBeenCalled();
    expect(doctorUndo.last(scope)).toBeUndefined();
  });

  it('rechecks existing names and changed membership on confirmation', async () => {
    api.modMeta.mockResolvedValue({ groups: [{ name: 'FIXES', mods: ['vp3'] }] });
    expect(await createSuggestion(ctx, ' fixes ', ['vp1'])).toBe('exists');
    expect(await createSuggestion(ctx, 'new', ['vp3'])).toBe('stale');
    expect(groupCheck('sample', ['missing'], [], mods)).toBe('stale');
    expect(groupCheck('sample', [], [], mods)).toBe('empty');
    expect(groupCheck(' ', ['vp1'], [], mods)).toBe('empty');
    expect(api.doctorTool).not.toHaveBeenCalled();
  });

  it('handles non-Latin names, shared dependencies and uninstalled entries', () => {
    const other = ['车辆', 'Машины'].flatMap((word) => [1, 2, 3].map((n) => mod(word + n, word + ' - ' + n)));
    const extras = [1, 2, 3].map((n) => mod('id' + n, String(n), ['lib', 'lib']));
    const active = [...other, ...extras, { ...mods[0], not_installed: true, dependencies: ['lib'] }];
    const groups = suggestGroups(active, new Set(), [...active, mod('lib', 'Library')]);
    expect(groups.map((g) => g.group)).toEqual(['车辆', 'Машины', 'Library']);
    expect(groups[2].reason).toEqual('dependency');
    expect(groups[2].mods).toHaveLength(3);
  });

  it('offers each Studio language', () => {
    expect(new Set(['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN'].map((lang) => doctorReviewWords(lang).apply)).size).toBe(7);
  });
});
