import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { expect, it } from 'vitest';
import { ShelfList, WikiTop } from './WikiNav';
import { PARTS, WIKI_LANGS, wikiPages } from './wikiPages';

const all = import.meta.glob('../locales/*.json', { eager: true, import: 'default' });

it.each(WIKI_LANGS)('keeps all topics, shelf navigation and screen help in %s', async (lang) => {
  const i18n = createInstance();
  const translation = all['../locales/' + lang + '.json'] as Record<string, string>;
  await i18n.init({ lng: lang, fallbackLng: false, resources: { [lang]: { translation } } });
  const header = renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(WikiTop, {
    currentScreen: 'settings', page: 'shelf:game', lang, search: 'workshop', onSearch: () => undefined,
    inputRef: createRef<HTMLInputElement>(), titleOf: () => null,
  })));
  expect(header.match(/role="tab"/g)).toHaveLength(PARTS.length);
  expect(header.match(/aria-selected="true"/g)).toHaveLength(1);
  expect(header).not.toMatch(/help\.thisScreen|modList\.clearSearch|wiki\.shelf\./);
  for (const part of PARTS) {
    const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(ShelfList, { part, lang })));
    const size = wikiPages(lang, part).length;
    expect(size).toBeGreaterThan(0);
    expect(html.match(/pz-wiki-topic/g)).toHaveLength(size);
    expect(html).toContain('pz-wiki-count">' + size + '</span>');
  }
});
