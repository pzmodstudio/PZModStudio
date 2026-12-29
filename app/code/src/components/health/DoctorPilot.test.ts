import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { CheckAsk } from './DidItWork';
import type { Check } from '../../services/didItWork';
import type { StudioPathsUI } from '../settings/SettingsModule';

const translations = import.meta.glob('../../locales/*.json', { eager: true, import: 'default' });

describe('Doctor follow-up', () => {
  for (const lang of ['en', 'es', 'de', 'pt-BR', 'fr', 'ru', 'zh-CN']) {
    it(lang, async () => {
      const translation = translations['../../locales/' + lang + '.json'] as Record<string, Record<string, string>>;
      const i18n = createInstance();
      await i18n.init({ lng: lang, fallbackLng: false, resources: { [lang]: { translation } } });
      const check: Check = {
        id: '1', target: { kind: 'fix', code: 'workshop_copy_stale', mod_id: 'Example', extra: { action: 'recopy_workshop' } },
        at: 1000, checked_at: 1100, recheck: 'fixed', ask: true, answer: '', answered_at: 0, played: 0, brain: '',
      };
      const render = () => renderToStaticMarkup(createElement(I18nextProvider, { i18n },
        createElement(CheckAsk, { check, paths: {} as StudioPathsUI, nameOf: id => id })));
      const html = render();
      for (const key of ['yes', 'no', 'unsure', 'copy']) expect(html).toContain(translation.pilot[key]);
      expect(html).toContain('Example');
      expect(html).not.toMatch(/pilot\.|doctorMemory\.|diag\.check\.|{{/);
      check.recheck = 'still';
      expect(render()).not.toEqual(html);
    });
  }
});
