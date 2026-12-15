import { focusKind, globalAction } from '../utils/shortcuts';
import { openQuickSearch } from './quickSearch';
import { cycleLayout } from './workLayout';

const shown = (el: HTMLElement) => el.getClientRects().length > 0;
/** A dialog in front owns the keys. */
const dialogOpen = () => [...document.querySelectorAll<HTMLElement>('[aria-modal="true"], .pz-dialog')].some(shown);

const press = (el: HTMLElement | null | undefined) => {
  if (el && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true') el.click();
};

/** The n-th screen of the modules column, as the player arranged it (rows marked data-nav-order). */
const moduleRow = (n: number) => document.querySelector<HTMLElement>(`[data-nav-order="${n}"]`);

/** The search box of the screen in front, else the quick search. */
const focusScreenSearch = () => {
  const box = [...document.querySelectorAll<HTMLInputElement>('.pz-main [data-screen-search], .pz-main [data-own-find-input]')].find(shown);
  if (!box) return openQuickSearch();
  box.focus();
  box.select();
};

/** Ctrl+1…9, Alt+Home, Ctrl+Enter, Ctrl+Shift+L and "/" app-wide (the list: utils/shortcuts.ts). */
export const installGlobalKeys = (goHub: () => void): (() => void) => {
  const key = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.repeat) return;
    const action = globalAction(e, focusKind(document.activeElement));
    if (!action || dialogOpen()) return;
    e.preventDefault();
    if (action.kind === 'module') press(moduleRow(action.n));
    else if (action.kind === 'hub') goHub();
    else if (action.kind === 'play') press(document.querySelector<HTMLElement>('[data-shortcut="play"]'));
    else if (action.kind === 'search') focusScreenSearch();
    else if (action.kind === 'layout') cycleLayout();
  };
  window.addEventListener('keydown', key);
  return () => window.removeEventListener('keydown', key);
};
