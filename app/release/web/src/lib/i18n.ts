import en from '../i18n/en.json';
import pt from '../i18n/pt-BR.json';
import fr from '../i18n/fr.json';
import de from '../i18n/de.json';
import ru from '../i18n/ru.json';
import zh from '../i18n/zh-CN.json';
import es from '../i18n/es.json';

export const LOCALES = { en: 'English', es: 'Español', 'pt-BR': 'Português (Brasil)', fr: 'Français', de: 'Deutsch', ru: 'Русский', 'zh-CN': '简体中文' } as const;
export type Lang = keyof typeof LOCALES;
export const DEFAULT_LANG: Lang = 'en';

const STRINGS: Record<Lang, Record<string, unknown>> = { en, es, 'pt-BR': pt, fr, de, ru, 'zh-CN': zh };

export const complete = (lang: Lang) => lang === DEFAULT_LANG || STRINGS[lang]._complete === true;

export function useStrings(lang: Lang) {
  const own = STRINGS[lang];
  const t = <T = string>(key: string, vars: Record<string, string | number> = {}): T => {
    if (!(key in own)) throw Error(`Missing ${lang}: ${key}`);
    const v = own[key] as T;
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
