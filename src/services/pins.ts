import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import i18next from 'i18next';
import { Pin as PinIcon, PinOff } from 'lucide-react';
import type { MenuItem } from '../components/common/ContextMenu';
import { getTaskbar } from './taskbar';
import { DEFAULT_PINS, Pin, PinKind, PinsState, SIDEBAR_PINS_KEY, addPin, isPinned, parsePins, pinKey, removePin } from '../utils/pins';

let state: PinsState = parsePins(typeof localStorage === 'undefined' ? null : localStorage.getItem(SIDEBAR_PINS_KEY));
const listeners = new Set<() => void>();

export const getPins = (): PinsState => state;

export const savePins = (next: PinsState) => {
  state = next;
  try {
    if (next.pins.length === 0 && next.favorites === DEFAULT_PINS.favorites) localStorage.removeItem(SIDEBAR_PINS_KEY);
    else localStorage.setItem(SIDEBAR_PINS_KEY, JSON.stringify(next));
  } catch {
    // only a convenience
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The pins, shared by the column and every menu that offers "Pin to the column". */
export const usePins = () => useSyncExternalStore(subscribe, getPins);

/** "Remove from the bar" (or "the column", where the pins are while the bar is off). */
export const unpinLabel = () => i18next.t(getTaskbar().on ? 'nav.pins.unpinBar' : 'nav.pins.unpin');

/** "Pin to the bar" ("to the column" with the bar off), or "Remove from..." when it is there already. */
export const pinMenuItem = (pin: Pin, separatorBefore = true): MenuItem =>
  isPinned(state, pin.kind, pin.id)
    ? { label: unpinLabel(), icon: PinOff, slot: 'W', separatorBefore, onSelect: () => savePins(removePin(state, pinKey(pin))) }
    : { label: i18next.t(getTaskbar().on ? 'nav.pins.pinBar' : 'nav.pins.pin'), icon: PinIcon, slot: 'W', separatorBefore, onSelect: () => savePins(addPin(state, pin)) };

// A pin opens its screen on one thing: the screen takes the request when it shows (or at once when shown).
export type FocusKind = Exclude<PinKind, 'mod' | 'module'>;
const FOCUS_EVENT = 'pzms-pin-focus';
let pending: { kind: FocusKind; id: string } | null = null;

export const requestPinFocus = (kind: FocusKind, id: string) => {
  pending = { kind, id };
  window.dispatchEvent(new Event(FOCUS_EVENT));
};

/** The thing a pin asked this screen to show, until `done()`. */
export function usePinFocus(kind: FocusKind): [string | null, () => void] {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const take = () => {
      if (pending?.kind !== kind) return;
      setId(pending.id);
      pending = null;
    };
    take();
    window.addEventListener(FOCUS_EVENT, take);
    return () => window.removeEventListener(FOCUS_EVENT, take);
  }, [kind]);
  return [id, useCallback(() => setId(null), [])];
}

/** Scrolls the element marked data-pin-target="id" into view and rings it for a moment. */
export const flashPinTarget = (id: string) => {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`[data-pin-target="${CSS.escape(id)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('pz-pin-flash');
    void el.offsetWidth;
    el.classList.add('pz-pin-flash');
    window.setTimeout(() => el.classList.remove('pz-pin-flash'), 2200);
  });
};
