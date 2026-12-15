import { OWN_SELECTOR, ctrlFAction, zoneOf } from '../utils/quickSearchKeys';

const OPEN_EVENT = 'pzms-quick-search';

/** Opens the quick search (the top bar's field, Ctrl+F). */
export const openQuickSearch = (query?: string) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: query }));

export const onQuickSearchOpen = (fn: (query?: string) => void) => {
  const on = (e: Event) => fn(typeof (e as CustomEvent).detail === 'string' ? (e as CustomEvent).detail : undefined);
  window.addEventListener(OPEN_EVENT, on);
  return () => window.removeEventListener(OPEN_EVENT, on);
};

/**
 * Ctrl+F app-wide, before WebView2's own find bar (a key the page cancels never reaches it).
 * A code editor keeps it; the Monitor's log gives it to its own search box.
 */
export const installCtrlF = (): (() => void) => {
  let lastPointer: Element | null = null;
  const down = (e: PointerEvent) => {
    lastPointer = e.target instanceof Element ? e.target : null;
  };
  const key = (e: KeyboardEvent) => {
    const active = document.activeElement;
    const where = active && active !== document.body ? active : lastPointer?.isConnected ? lastPointer : null;
    const action = ctrlFAction(e, zoneOf(where));
    if (action === 'none' || action === 'leave') return;
    e.preventDefault();
    if (action === 'own') {
      const input = where?.closest(OWN_SELECTOR)?.querySelector<HTMLInputElement>('[data-own-find-input]');
      if (input) {
        input.focus();
        input.select();
        return;
      }
    }
    openQuickSearch();
  };
  window.addEventListener('keydown', key, true);
  window.addEventListener('pointerdown', down, true);
  return () => {
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('pointerdown', down, true);
  };
};
