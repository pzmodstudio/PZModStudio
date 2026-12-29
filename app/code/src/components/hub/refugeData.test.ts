import { describe, expect, it, vi } from 'vitest';
import { profileChoice, readRefuge, recentDays, refugeNoteKey, saveRefuge, workshopItems } from './refugeData';
import { refugeWords } from './refugeWords';

describe('Survival Home', () => {
  it('previews profiles, wraps and falls back without switching anything', () => {
    const current = { id: 'old', name: 'Active' };
    const other = { id: 'new', name: 'Other' };
    const profiles = [other, current];
    expect(profileChoice(current, profiles, 'new')).toEqual({ shown: other, previous: 'old', next: 'old', canStep: true });
    expect(profileChoice(current, [], 'new')).toEqual({ shown: current, previous: 'old', next: 'old', canStep: false });
    expect(profiles).toEqual([other, current]);
  });

  it('counts each installed Workshop item once, including mixed local folders', () => {
    const mods = ['02','0','-1','9999999999','32','32','13'].map(workshop_id => ({ workshop_id, not_installed: false }));
    expect(workshopItems([...mods,{ workshop_id:'21', not_installed:true }])).toBe(2);
  });

  it('only counts available client starts in local days, today last', () => {
    const now = new Date(2026, 0, 1, 12);
    const client = (d: number, h = 12) => ({ kind: 'client' as const, started: new Date(2026, 0, d, h).getTime()/1000 });
    const days = recentDays([client(1,13),client(1),client(1,0),client(-5),client(-6),{ ...client(0),kind:'server' }],now,'es');
    expect(days.map(day => day.count)).toEqual([1,0,0,0,0,0,2]);
  });

  it('keeps chalk notes apart from other profiles, folders and Home notes', () => {
    const keys = [refugeNoteKey('a','b/c'),refugeNoteKey('a/b','c'),refugeNoteKey('a','c'),'pz_hub_notes'];
    expect(new Set(keys).size).toBe(4);
    vi.stubGlobal('localStorage', { setItem(){ throw new Error('full'); }, getItem(){ throw new Error('denied'); } });
    try {
      expect(readRefuge(keys[0])).toBe('');
      expect(saveRefuge(keys[0], 'a')).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });

  it('names the controls in all seven locales', () => {
    const labels = ['en','es','pt-BR','fr','de','ru','zh-CN'].map(refugeWords);
    expect(new Set(labels.map(l => l.open)).size).toBe(7);
    for (const l of labels) expect(Object.values(l).every(v => v.trim().length > 0)).toBe(true);
  });
});
