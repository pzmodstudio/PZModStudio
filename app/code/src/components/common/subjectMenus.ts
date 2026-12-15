import type React from 'react';
import i18next from 'i18next';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Eraser, Hash, RotateCcw } from 'lucide-react';
import { MenuItem, menuSubjectProps, offerSubjectItems } from './ContextMenu';
import { askText } from './ask';
import { pagerItems, parsePage } from './menuSubject';

/**
 * The right-click subjects screens share: a pager, a search field, a filter row. Each returns the
 * attributes to spread on the element (`menuSubjectProps`): its kind, its name and the items it
 * adds to what the menu finds it is (menuSubject).
 */

const tt = (k: string, o?: Record<string, unknown>) => String(i18next.t(k, o as never));

/** "Go to page…": asks which, goes there when it is one. */
const askPage = (pages: number, go: (page: number) => void) => async () => {
  const text = await askText({ title: tt('contextMenu.pager.goToTitle'), body: tt('contextMenu.pager.goToBody', { count: pages }) });
  const p = parsePage(text, pages);
  if (p !== null) go(p);
};

/** A pager's items: first, previous, next, last, go to a page. */
export const pagerMenuItems = (page: number, pages: number, go: (page: number) => void): MenuItem[] =>
  pagerItems(page, pages, go, tt, askPage(pages, go), { first: ChevronsLeft, previous: ChevronLeft, next: ChevronRight, last: ChevronsRight, goTo: Hash }) as MenuItem[];

/** A pager ("Pages: Page 3 of 40"), with its items. */
export const pagerSubject = (page: number, pages: number, go: (page: number) => void) =>
  menuSubjectProps('pager', tt('contextMenu.pager.label', { page, count: pages }), () => pagerMenuItems(page, pages, go));

/** "Clear search", doing what the field's own clear button does (not only emptying the text). */
export const clearSearchItem = (onClear: () => void): MenuItem => ({ label: tt('contextMenu.field.clearSearch'), icon: Eraser, tone: 'danger', onSelect: onClear });

/**
 * A search field ("Search: Steam Workshop"): the field's cut, copy, paste come with it; `onClear`
 * makes "Clear search" do all the field's clear button does. Spread on the `<input>`.
 */
export const searchSubject = (label: string, onClear?: () => void, extra: () => MenuItem[] = () => []) =>
  menuSubjectProps('search', label, () => [...(onClear ? [clearSearchItem(onClear)] : []), ...extra()]);

/** "Reset all filters", offered when any filter is not at its default. */
export const resetAllFiltersItem = (onReset: () => void): MenuItem => ({ label: tt('contextMenu.option.resetAll'), icon: RotateCcw, onSelect: onReset });

/** A row of filters: right-clicked anywhere in it, "Reset all filters" (only while one is set). Spread on the row. */
export const filterRowProps = (active: boolean, onReset: () => void) =>
  active ? { onContextMenu: (e: React.MouseEvent) => offerSubjectItems(e, [resetAllFiltersItem(onReset)]) } : {};
