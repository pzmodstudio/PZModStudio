import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import type { StudioPathsUI } from '../../types';
import { AskDoctor } from './AskDoctor';

vi.mock('./useDoctorCtx', () => ({ useDoctorCtx: () => ({ ctx: {}, card: null, loaded: true, setCard: vi.fn() }) }));
vi.mock('./knowledgeGraph', () => ({ knowledgeGraph: vi.fn() }));
vi.mock('./doctorReports', () => ({ REPORTS: [] }));
vi.mock('./doctorModCard', () => ({}));
vi.mock('./ReviewPlanPanel', () => ({}));
vi.mock('./AnswerCard', () => ({}));
vi.mock('./DoctorReview', () => ({}));
vi.mock('../windows/open', () => ({ openCompanion: vi.fn() }));
vi.mock('../health/healthFixes', () => ({}));
vi.mock('../../services/tauri', () => ({ TauriService: {} }));

const locales = import.meta.glob('../../locales/*.json', { eager: true, import: 'default' });
it.each(['en', 'es', 'pt-BR', 'de', 'fr', 'zh-CN', 'ru'])('shows three tasks without a free text prompt in the Doctor window in %s', async lang => {
  const i18n = createInstance();
  const translation = locales['../../locales/' + lang + '.json'] as Record<string, string>;
  await i18n.init({ lng: lang, fallbackLng: false, resources: { [lang]: { translation } } });
  const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(AskDoctor, {
    paths: {} as StudioPathsUI, mods: [], floating: true, workshop: 'workshop-body', inspect: vi.fn(),
  })));
  expect(html.match(/class="doc-choice"/g)).toHaveLength(3);
  expect(html).not.toContain('<input');
  expect(html).not.toContain('workshop-body');
  expect(html).not.toContain('doctorDesk.');
  expect(html).toContain('<section hidden=""');
  expect(html).not.toContain('role="combobox"');
});
