import { LOCALES, complete, page, type Lang } from './i18n';
import { modules } from './data';

const all = Object.keys(LOCALES) as Lang[];

export function routes() {
  const shared = ['', 'download/', 'changelog/'].map((path) => ({ path, langs: all }));
  const screens = modules().map((m) => ({ path: `screens/${m.id}/`, langs: ['en'] as Lang[] }));
  return [...shared, ...screens].map((r) => ({ ...r, langs: r.langs.filter(complete) }));
}

export const abs = (lang: Lang, path: string, site: URL) => new URL(page(lang, path), site).href;
