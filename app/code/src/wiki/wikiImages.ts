const URLS = import.meta.glob('../../../../docs/app/img/**/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const PREFIX = '../../../../docs/app/img/';

const keyOf = (id: string, lang?: string) => `${PREFIX}${lang ? `${lang}/` : ''}${id}.webp`;

export const wikiImageUrl = (id: string, lang: string): string | null => URLS[keyOf(id, lang)] ?? URLS[keyOf(id)] ?? URLS[keyOf(id, 'en')] ?? null;

export const wikiImageIds = (): string[] => Object.keys(URLS).map((k) => k.slice(PREFIX.length).replace(/\.webp$/, ''));
