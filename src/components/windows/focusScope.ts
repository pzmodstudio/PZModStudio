import type { KeyScope } from '../../utils/windows';

const NOT_TEXT = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image']);

/** A field where keys type or move the caret: Ctrl+arrows and Esc belong to it. */
export const isTextTarget = (el: Element | null): boolean => {
  if (!el) return false;
  if (el.closest('.monaco-editor, [data-find="editor"]')) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !NOT_TEXT.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
};

export const keyScope = (): KeyScope => {
  const el = document.activeElement;
  return {
    inWindow: !!el?.closest('[data-app-window]'),
    text: isTextTarget(el),
    modal: !!document.querySelector('[aria-modal="true"]'),
  };
};

/** What a press on it does not count as "the background": windows, the bar, menus, floating chrome, modals. */
export const KEEP_SELECTOR = '[data-app-window], [data-window-keep], [data-help-panel], .pz-taskbar-wrap, .pz-taskbar-edge, [role="menu"], [role="tooltip"], [role="listbox"], .pz-float';
