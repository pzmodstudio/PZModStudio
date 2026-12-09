import { describe, expect, it } from 'vitest';
import { GUIDE_OF_TAB } from './screenGuides';
import en from '../../locales/en.json';
import es from '../../locales/es.json';
import ptBR from '../../locales/pt-BR.json';
import fr from '../../locales/fr.json';
import de from '../../locales/de.json';
import ru from '../../locales/ru.json';
import zhCN from '../../locales/zh-CN.json';

const SCREENS = ['HOME', 'MOD_LIST', 'HEALTH', 'BROWSE', 'DOWNLOADS', 'SERVERS', 'PROFILES', 'SAVES', 'WHATS_NEW', 'MAPS', 'MERGER', 'MONITOR', 'DEVELOPER', 'SETTINGS'];
const LOCALES = { en, es, 'pt-BR': ptBR, fr, de, ru, 'zh-CN': zhCN } as Record<string, { guide: Record<string, unknown> }>;

describe('screen guides in the help column', () => {
  it('every screen id maps to a guide or to none, explicitly', () => {
    expect(Object.keys(GUIDE_OF_TAB).sort()).toEqual([...SCREENS].sort());
  });

  it('the screens that had an on-page guide keep it', () => {
    expect(GUIDE_OF_TAB.HEALTH).toBe('health');
    expect(GUIDE_OF_TAB.MERGER).toBe('merger');
    expect(GUIDE_OF_TAB.DEVELOPER).toBe('developer');
  });

  it('every screen except the Hub has a guide', () => {
    for (const [tab, page] of Object.entries(GUIDE_OF_TAB)) {
      if (tab === 'HUB') continue;
      expect(page, `${tab} has no guide`).not.toBeNull();
    }
  });

  it('every guide has its texts in all 7 languages', () => {
    const pages = Object.values(GUIDE_OF_TAB).filter((p): p is NonNullable<typeof p> => p !== null);
    for (const [lang, file] of Object.entries(LOCALES)) {
      for (const key of ['title', 'what', 'who', 'touches']) expect(file.guide[key], `${lang} guide.${key}`).toBeTruthy();
      for (const page of pages) {
        const g = file.guide[page] as Record<string, string> | undefined;
        for (const key of ['what', 'who', 'touches']) expect(g?.[key], `${lang} guide.${page}.${key}`).toBeTruthy();
        // The optional "How you get here" row is in every language or in none.
        const enFlow = Boolean((LOCALES.en.guide[page] as Record<string, string> | undefined)?.flow);
        expect(Boolean(g?.flow), `${lang} guide.${page}.flow`).toBe(enFlow);
      }
    }
  });
});
