import type { UiMode } from './uiMode';

/**
 * Dev: a sub-switch of Complete (the column's "View: Simple | Complete", or the bar's "⋯" menu when
 * there is no column). It shows what only people building on the Studio use. The choice is kept on
 * this PC under the key Settings used before (`pz_show_advanced`), so a player who had it on keeps
 * it; in Simple the switch is hidden and the features are off, and the choice comes back in Complete.
 */
export const DEV_KEY = 'pz_show_advanced';
/** Sent on window when the Dev choice changes; `detail` is the new choice. */
export const DEV_EVENT = 'pzms-advanced-changed';
/** Set once the note "Dev moved here" was shown (the first time Complete is shown after the move). */
export const DEV_NOTE_KEY = 'pz_dev_moved_note_seen';

type Store = Pick<Storage, 'getItem' | 'setItem'> | null;
const local = (): Store => (typeof localStorage === 'undefined' ? null : localStorage);

/** The player's Dev choice, whatever the mode (remembered while in Simple). */
export const readDevChoice = (storage: Store = local()): boolean => {
  try {
    return storage?.getItem(DEV_KEY) === 'true';
  } catch {
    return false;
  }
};

/** Whether the Dev features are on now: chosen, and in Complete. */
export const devActive = (mode: UiMode, choice: boolean): boolean => mode === 'advanced' && choice;

/** Whether the Dev switch is shown: only in Complete. */
export const devSwitchShown = (mode: UiMode): boolean => mode === 'advanced';

/** The player switches Dev on or off (kept on this PC, announced to every screen). */
export const setDevChoice = (on: boolean, storage: Store = local()) => {
  try {
    storage?.setItem(DEV_KEY, String(on));
  } catch {
    // the session keeps it
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<boolean>(DEV_EVENT, { detail: on }));
};

/** The note "Dev moved here": the first time Complete is shown after this update, once. */
export const devNoteDue = (mode: UiMode, storage: Store = local()): boolean => {
  if (mode !== 'advanced' || !storage) return false;
  try {
    return storage.getItem(DEV_NOTE_KEY) === null;
  } catch {
    return false;
  }
};

export const markDevNoteSeen = (storage: Store = local()) => {
  try {
    storage?.setItem(DEV_NOTE_KEY, '1');
  } catch {
    // shown again next time: no harm
  }
};

/**
 * The mode on the page's root, for kits to draw by: html[data-mode="simple|complete"] and
 * html[data-dev="true"] while the Dev features are on (absent otherwise).
 */
export const applyModeAttributes = (root: HTMLElement, mode: UiMode, choice: boolean) => {
  root.setAttribute('data-mode', mode === 'simple' ? 'simple' : 'complete');
  if (devActive(mode, choice)) root.setAttribute('data-dev', 'true');
  else root.removeAttribute('data-dev');
};

/** Keeps the root's data-mode / data-dev in step with the view and the Dev choice (main.tsx, once). */
export const watchModeAttributes = (root: HTMLElement, readMode: () => UiMode, modeEvent: string): (() => void) => {
  const sync = () => applyModeAttributes(root, readMode(), readDevChoice());
  sync();
  window.addEventListener(modeEvent, sync);
  window.addEventListener(DEV_EVENT, sync);
  return () => {
    window.removeEventListener(modeEvent, sync);
    window.removeEventListener(DEV_EVENT, sync);
  };
};
