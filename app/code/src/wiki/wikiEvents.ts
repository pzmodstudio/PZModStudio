export const WIKI_PAGE_EVENT = 'pzms-help-page';
export const WIKI_SEARCH_EVENT = 'pzms-wiki-search';
export const WIKI_SHOWN_EVENT = 'pzms-wiki-shown';

export const WIKI_TOGGLE_EVENT = 'pzms-wiki-toggle';
export const toggleWiki = () => window.dispatchEvent(new Event(WIKI_TOGGLE_EVENT));

export interface WikiOpen {
  page: string;
  section?: number;
}

export const openWikiPage = (page: string, section?: number) =>
  window.dispatchEvent(new CustomEvent<WikiOpen | string>(WIKI_PAGE_EVENT, { detail: section === undefined ? page : { page, section } }));

export const openWikiSearch = (query = '') => window.dispatchEvent(new CustomEvent<string>(WIKI_SEARCH_EVENT, { detail: query }));

export const wikiOpenOf = (detail: unknown): WikiOpen | null =>
  typeof detail === 'string' ? { page: detail } : detail && typeof (detail as WikiOpen).page === 'string' ? (detail as WikiOpen) : null;
