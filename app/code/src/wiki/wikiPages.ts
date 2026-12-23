export const PARTS = ['studio', 'game', 'modding'] as const;
export type Part = (typeof PARTS)[number];
export const WIKI_LANGS = ['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN'];

export interface WikiPage {
  id: string;
  part: Part;
  lang: string;
  folder: string;
  title: string;
  aliases: string[];
  help: string[];
  related: string[];
  version: number;
  order: number;
  body: string;
}

export const UNORDERED = 1000;

const RAW = import.meta.glob('../../../../docs/app/*/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const list = (s: string | undefined) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export const parseHeader = (text: string): { fields: Record<string, string>; body: string } => {
  const clean = text.replace(/^﻿/, '').replace(/\r/g, '');
  const m = clean.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { fields: {}, body: clean };
  const fields: Record<string, string> = {};
  for (const line of m[1].split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return { fields, body: clean.slice(m[0].length).replace(/^\n+/, '') };
};

export const parsePage = (path: string, text: string): WikiPage | null => {
  const m = path.match(/\/([^/]+)\/([^/]+)\/([^/]+)\.md$/);
  if (!m) return null;
  const { fields, body } = parseHeader(text);
  return {
    id: fields.id || m[3],
    part: (fields.part || m[2]) as Part,
    lang: m[1],
    folder: m[2],
    title: (body.match(/^#\s+(.+)$/m)?.[1] ?? m[3]).replace(/[*`]/g, '').trim(),
    aliases: list(fields.aliases),
    help: list(fields.help),
    related: list(fields.related),
    version: Number(fields.version) || 0,
    order: Number(fields.order) || UNORDERED,
    body,
  };
};

const ALL: WikiPage[] = Object.entries(RAW)
  .map(([p, t]) => parsePage(p, t))
  .filter((p): p is WikiPage => !!p);
const BY: Map<string, Map<string, WikiPage>> = new Map();
for (const p of ALL) {
  if (!BY.has(p.lang)) BY.set(p.lang, new Map());
  BY.get(p.lang)!.set(p.id, p);
}

export const allWikiPages = (): WikiPage[] => ALL;

export const langOf = (language: string): string => {
  if (BY.has(language)) return language;
  const base = language.split(/[-_]/)[0].toLowerCase();
  return WIKI_LANGS.find((l) => l.split('-')[0].toLowerCase() === base) ?? 'en';
};

export const wikiPage = (id: string, language: string): WikiPage | null => {
  const en = BY.get('en')?.get(id);
  if (!en) return null;
  const own = BY.get(langOf(language))?.get(id);
  return own ? { ...en, lang: own.lang, title: own.title, aliases: [...own.aliases, ...en.aliases], body: own.body, version: own.version } : en;
};

export const wikiIds = (): string[] => [...(BY.get('en')?.keys() ?? [])];

export const wikiPages = (language: string, part?: Part): WikiPage[] =>
  wikiIds()
    .map((id) => wikiPage(id, language)!)
    .filter((p) => !part || p.part === part)
    .sort((a, b) => a.order - b.order);

const claimed = (pattern: string, id: string) => pattern === id || (pattern.endsWith('*') && id.startsWith(pattern.slice(0, -1)));

export const pageOfHelp = (helpId: string, pages: WikiPage[] = wikiPages('en')): string | null => {
  let best: { page: string; len: number } | null = null;
  for (const p of pages)
    for (const pattern of p.help) {
      if (!claimed(pattern, helpId)) continue;
      const len = pattern === helpId ? Infinity : pattern.length;
      if (!best || len > best.len) best = { page: p.id, len };
    }
  return best?.page ?? null;
};
