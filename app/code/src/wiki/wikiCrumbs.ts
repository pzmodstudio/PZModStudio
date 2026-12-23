import { PARTS, Part, wikiPage } from './wikiPages';

export type CrumbKind = 'root' | 'shelf' | 'page' | 'search';

export interface Crumb {
  kind: CrumbKind;
  label: string;
  to: string | null;
}

export interface CrumbLabels {
  root: string;
  search: string;
  shelf: (part: Part) => string;
  title: (page: string) => string | null;
}

export const isShelfPage = (page: string): boolean => page.startsWith('shelf:');
export const shelfPart = (page: string): Part | null => (isShelfPage(page) ? (page.slice(6) as Part) : null);

export const rootTarget = (lang: string): string => (wikiPage('index', lang) ? 'index' : `shelf:${PARTS[0]}`);

export const crumbs = (page: string, lang: string, searching: boolean, labels: CrumbLabels): Crumb[] => {
  const root: Crumb = { kind: 'root', label: labels.root, to: rootTarget(lang) };
  if (searching) return [root, { kind: 'search', label: labels.search, to: null }];
  const part = shelfPart(page);
  if (part) return [root, { kind: 'shelf', label: labels.shelf(part), to: null }];
  const p = wikiPage(page, lang);
  const title = p?.title ?? labels.title(page) ?? page;
  if (!p) return [root, { kind: 'page', label: title, to: null }];
  return [root, { kind: 'shelf', label: labels.shelf(p.part), to: `shelf:${p.part}` }, { kind: 'page', label: title, to: null }];
};
