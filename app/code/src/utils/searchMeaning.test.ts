import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import en from '../locales/en.json';
import es from '../locales/es.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import ptBR from '../locales/pt-BR.json';
import ru from '../locales/ru.json';
import zhCN from '../locales/zh-CN.json';
import { buildIndex, flatHits, searchQuick } from './quickSearch';
import { meaningful } from './searchWords';
import { fixedEntries } from '../components/quick/quickEntries';

const LOCALES: Record<string, unknown> = { en, es, de, fr, 'pt-BR': ptBR, ru, 'zh-CN': zhCN };
const tOf = (locale: unknown) =>
  ((key: string, opts?: { defaultValue?: string }) => {
    const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], locale);
    return typeof v === 'string' ? v : (opts?.defaultValue ?? key);
  }) as unknown as TFunction;
const topSetting = (lang: string, q: string) => {
  const index = buildIndex(fixedEntries(tOf(LOCALES[lang]), { simple: true, developer: false, hasProfile: true }));
  return flatHits(searchQuick(index, q)).find((h) => h.item.kind === 'setting')?.item.key;
};
const TEXT_SIZE = 'setting:settings.look.textSize';

describe('settings found by meaning', () => {
  const cases: [string, string[]][] = [
    ['en', ['text size', 'bigger font', 'make text bigger', 'font size', 'where is the text size option', 'zoom']],
    ['es', ['letra más grande', 'agrandar texto', 'tamaño de letra', 'tamaño del texto', 'quiero la letra mas grande', 'achicar la letra', 'opción de tamaño de texto']],
    ['de', ['Schriftgröße', 'größere Schrift', 'Text vergrößern']],
    ['fr', ['taille du texte', 'texte plus grand', 'agrandir le texte']],
    ['pt-BR', ['letra maior', 'aumentar texto', 'tamanho da letra']],
    ['ru', ['размер шрифта', 'увеличить текст', 'крупнее']],
    ['zh-CN', ['字体大小', '文字大小', '放大文字']],
  ];
  for (const [lang, queries] of cases)
    for (const q of queries)
      it(`${lang}: "${q}" lands on Text size`, () => {
        expect(topSetting(lang, q)).toBe(TEXT_SIZE);
      });

  it('keeps the words when a query is only small words', () => {
    expect(meaningful(['del'])).toEqual(['del']);
    expect(meaningful(['tamano', 'del', 'texto'])).toEqual(['tamano', 'texto']);
  });
});
