import { describe, expect, it } from 'vitest';

// One name per concept in each language (the glossary is private/i18n-glossary.md). These are the
// variants that were replaced by the chosen term; a new text with one of them brings the double name back.
const BANNED: Record<string, { re: RegExp; use: string }[]> = {
  en: [{ re: /[Ff]avourite/, use: 'Favorite(s)' }],
  es: [
    { re: /\bAjustes\b/, use: 'Configuración (the screen)' },
    { re: /\b(un|mismo) build\b/, use: 'una / misma build' },
    { re: /\bpines\b/, use: 'fijados' },
    { re: /Qué hay de nuevo/, use: 'Novedades' },
  ],
  'pt-BR': [
    { re: /[Pp]ré-lançamento/, use: 'pre-release' },
    { re: /\bmesmo build\b/, use: 'mesma build' },
    { re: /O que há de novo/, use: 'Novidades' },
  ],
  fr: [
    { re: /[Pp]re-release/, use: 'pré-version' },
    { re: /[Pp]réversion/, use: 'pré-version' },
    { re: /[Vv]ersions? gardées?/, use: 'version(s) conservée(s)' },
  ],
  de: [
    { re: /Vorabversion/, use: 'Pre-Release' },
    { re: /\b[Dd]as Pre-Release|eingefrorenes Pre-Release/, use: 'die Pre-Release' },
    { re: /Meine stabile|[Dd]eine stabile (ist|ein)|zur stabilen\b/, use: 'die Stabile (the build, as a noun)' },
    { re: /([Bb]ehaltene|[Aa]ufbewahrte)[nr]? Version/, use: 'gespeicherte Version' },
    { re: /\bThem(e|es|as)\b/, use: 'Design' },
  ],
  ru: [
    { re: /[Пп]редрелиз/, use: 'пре-релиз' },
    { re: /(^|[^A-Za-z])Hub\b/, use: 'Хаб' },
    { re: /Разделы Studio|колонк\S* разделов/, use: 'Модули Studio / колонка модулей' },
  ],
  'zh-CN': [
    { re: /正式版/, use: '稳定版' },
    { re: /监视器/, use: '监控中心' },
    { re: /收藏夹/, use: '收藏' },
    { re: /配置档/, use: '配置方案' },
    { re: /Doctor/, use: '医生' },
    { re: /2\.0 新功能/, use: '2.0 的新内容' },
  ],
};

const LOCALES = import.meta.glob('../locales/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

/** Every text of a locale, dotted key -> text. */
const flatten = (obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> => {
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') out[key] = v;
      else flatten(v, key, out);
    }
  }
  return out;
};

describe('glossary: one name per concept', () => {
  for (const [lang, rules] of Object.entries(BANNED)) {
    it(`${lang} uses the glossary's terms`, () => {
      const data = LOCALES[`../locales/${lang}.json`];
      expect(data, `locale ${lang} not found`).toBeTruthy();
      const texts = flatten(data);
      const found: string[] = [];
      for (const [key, text] of Object.entries(texts)) {
        for (const { re, use } of rules) {
          const m = text.match(re);
          if (m) found.push(`${key}: "${m[0]}" -> use ${use}`);
        }
      }
      expect(found).toEqual([]);
    });
  }
});
