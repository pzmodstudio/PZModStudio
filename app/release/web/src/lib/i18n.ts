import en from '../i18n/en.json';
import es from '../i18n/es.json';

export const LOCALES = { en: 'English', es: 'Español' } as const;
export type Lang = keyof typeof LOCALES;
export const DEFAULT_LANG: Lang = 'en';

const STRINGS: Record<Lang, Record<string, unknown>> = { en, es };

export const complete = (lang: Lang) => lang === DEFAULT_LANG || STRINGS[lang]._complete === true;

export function useStrings(lang: Lang) {
  const own = STRINGS[lang];
  const t = <T = string>(key: string, vars: Record<string, string | number> = {}): T => {
    const v = (key in own ? own[key] : (en as Record<string, unknown>)[key]) as T;
    if (typeof v !== 'string') return v;
    return v.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) as T;
  };
  return t;
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const asset = (p: string) => `${base}/${p.replace(/^\//, '')}`;

export const page = (lang: Lang, p = '') => {
  const prefix = lang === DEFAULT_LANG ? '' : `/${lang}`;
  const rest = p.replace(/^\//, '');
  return `${base}${prefix}/${rest}`;
};
