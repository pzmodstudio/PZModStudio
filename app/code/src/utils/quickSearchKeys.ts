/** Who gets Ctrl+F: a code editor keeps its own find, a marked zone its own search box, else the quick search. */

export type FindZone = 'editor' | 'own' | 'app';
export type CtrlFAction = 'none' | 'leave' | 'own' | 'open';

interface KeyLike {
  key?: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** Ctrl+F (Cmd+F), without Alt (AltGr is Ctrl+Alt) or Shift. */
export const isFindKey = (e: KeyLike): boolean =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key?.toLowerCase() === 'f' || e.code === 'KeyF');

/** Monaco (Merger, Developer) or anything marked data-find="editor"; a zone marked data-own-find. */
export const EDITOR_SELECTOR = '.monaco-editor, [data-find="editor"]';
export const OWN_SELECTOR = '[data-own-find]';

export const zoneOf = (el: { closest: (s: string) => unknown } | null | undefined): FindZone => {
  if (!el || typeof el.closest !== 'function') return 'app';
  if (el.closest(EDITOR_SELECTOR)) return 'editor';
  if (el.closest(OWN_SELECTOR)) return 'own';
  return 'app';
};

/** leave: do nothing (the editor opens its find); own: focus the zone's search box; open: the quick search. */
export const ctrlFAction = (e: KeyLike, zone: FindZone): CtrlFAction => {
  if (!isFindKey(e)) return 'none';
  return zone === 'editor' ? 'leave' : zone === 'own' ? 'own' : 'open';
};
