import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { StudioPathsUI } from '../../types';
import { buildGoals, buildPage, keepSteps, testSteps } from './buildGoals';
import { FrozenSessions } from './FrozenSessions';
import type { GameBuildsView } from './gameBuilds';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../services/tauri', () => ({ TauriService: {} }));
vi.mock('../common/javaReview', () => ({ reviewJava: vi.fn() }));
vi.mock('../common/ask', () => ({ ask: vi.fn() }));
vi.mock('../../i18n/backendText', () => ({ issueText: vi.fn() }));

describe('build objectives', () => {
  it('preserves every entry point without exposing SteamCMD outside developer mode', () => {
    for (const page of [...keepSteps, ...testSteps, 'space']) expect(buildPage(page, false)).toBe(page);
    expect(buildPage('', true)).toBe('overview');
    expect(buildPage('unrecognized', true)).toBe('overview');
    expect(buildPage('steamcmd', false)).toBe('overview');
    expect(buildPage('steamcmd', true)).toBe('steamcmd');
  });
  it('provides all objectives and steps in each supported language', () => {
    const locales = ['en', 'es', 'pt-BR', 'de', 'fr', 'zh-CN', 'ru'].map(buildGoals);
    for (const key of Object.keys(locales[0]) as (keyof typeof locales[number])[]) {
      expect(locales.every((locale) => locale[key].trim().length > 0)).toBe(true);
      expect(locales.slice(1).every((locale) => locale[key] !== locales[0][key])).toBe(true);
    }
  });
  it('shows storage tools separately from session creation and isolated play', () => {
    const show = (section: string) => renderToStaticMarkup(createElement(FrozenSessions, {
      paths: {} as StudioPathsUI, view: { frozen: [] } as unknown as GameBuildsView, close: vi.fn(), section,
    }));
    expect(show('space')).toContain('fz.measure');
    expect(show('space')).not.toContain('fz.tour');
    expect(show('sessions')).toContain('fz.tour');
    expect(show('sessions')).not.toContain('fz.measure');
  });
});
