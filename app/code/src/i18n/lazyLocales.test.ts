import { afterAll, describe, expect, it } from 'vitest';
import i18next, { AVAILABLE_LANGUAGES, i18nReady } from './index';
import en from '../locales/en.json';
import fr from '../locales/fr.json';
import zhCN from '../locales/zh-CN.json';
import source from './index.ts?raw';

const at = (bundle: unknown, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], bundle);

describe('languages are loaded when they are used', () => {
  afterAll(async () => {
    await i18next.changeLanguage('en');
  });

  it('keeps no language in the entry bundle', () => {
    expect(source).not.toMatch(/eager:\s*true/);
    expect(source).toContain("type: 'backend'");
  });

  it('knows every language file without loading it', () => {
    expect(AVAILABLE_LANGUAGES.map((l) => l.code)).toEqual(['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN']);
  });

  it('says English once ready, then each language after it is chosen', async () => {
    await i18nReady;
    expect(i18next.t('nav.modList')).toBe(at(en, 'nav.modList'));
    await i18next.changeLanguage('fr');
    expect(i18next.t('nav.modList')).toBe(at(fr, 'nav.modList'));
    await i18next.changeLanguage('zh-CN');
    expect(i18next.t('nav.modList')).toBe(at(zhCN, 'nav.modList'));
  });

  it('falls back to English for a language with no file', async () => {
    await i18next.changeLanguage('xx');
    expect(i18next.t('nav.modList')).toBe(at(en, 'nav.modList'));
  });
});
