import { describe, expect, it } from 'vitest';
import { crumbs, rootTarget, shelfPart } from './wikiCrumbs';
import { wikiPage } from './wikiPages';

const labels = { root: 'Wiki', search: 'Search', shelf: (p: string) => `Shelf ${p}`, title: (page: string) => (page === 'keys' ? 'Keyboard shortcuts' : null) };

describe('the wiki breadcrumb', () => {
  it('is Wiki, the shelf, the page: each step but the last leads somewhere', () => {
    const settings = wikiPage('settings', 'en')!;
    const c = crumbs('settings', 'en', false, labels);
    expect(c.map((x) => x.kind)).toEqual(['root', 'shelf', 'page']);
    expect(c.map((x) => x.label)).toEqual(['Wiki', `Shelf ${settings.part}`, settings.title]);
    expect(c[0].to).toBe(rootTarget('en'));
    expect(c[1].to).toBe(`shelf:${settings.part}`);
    expect(c[2].to).toBeNull();
  });

  it('shows the title once: the page step is the only place it appears', () => {
    const settings = wikiPage('settings', 'en')!;
    const c = crumbs('settings', 'en', false, labels);
    expect(c.filter((x) => x.label === settings.title)).toHaveLength(1);
    expect(c.filter((x) => x.label === 'Wiki')).toHaveLength(1);
  });

  it('is Wiki and the shelf on a shelf', () => {
    const c = crumbs('shelf:game', 'en', false, labels);
    expect(c.map((x) => x.label)).toEqual(['Wiki', 'Shelf game']);
    expect(shelfPart('shelf:game')).toBe('game');
    expect(c[1].to).toBeNull();
  });

  it('is Wiki and Search while searching, whatever the page', () => {
    expect(crumbs('settings', 'en', true, labels).map((x) => x.label)).toEqual(['Wiki', 'Search']);
  });

  it('has Wiki and the title for a page that is not in a shelf', () => {
    expect(crumbs('keys', 'en', false, labels).map((x) => x.label)).toEqual(['Wiki', 'Keyboard shortcuts']);
  });

  it('takes the page title in the language asked', () => {
    const es = wikiPage('settings', 'es')!;
    expect(crumbs('settings', 'es', false, labels)[2].label).toBe(es.title);
  });

  it('the root leads to the index page', () => {
    expect(rootTarget('en')).toBe('index');
  });
});
