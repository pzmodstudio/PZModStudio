import { useCallback, useRef, useSyncExternalStore } from 'react';

/**
 * Following state that can change while something is open.
 *
 * A panel, menu or card that reads a store once (useState initialised from it, a ref, a value
 * passed when it opened) keeps showing what was true then. These helpers make the reading live:
 * every store and event it depends on is one source, and the value is read again on any change.
 */

/** Calls `onChange` on every change; returns the way to stop. */
export type Subscribe = (onChange: () => void) => () => void;

/** Several sources as one: a change in any of them is a change. */
export const anyOf =
  (...sources: Subscribe[]): Subscribe =>
  (onChange) => {
    const offs = sources.map((s) => s(onChange));
    return () => offs.forEach((off) => off());
  };

/** A window event as a source (`resize`, a Studio `pzms-*` event); nothing outside a browser. */
export const onWindowEvent =
  (name: string): Subscribe =>
  (onChange) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(name, onChange);
    return () => window.removeEventListener(name, onChange);
  };

const sameItem = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])));

/** Equal by value one level down: plain objects by their keys, arrays (also as a key's value) by their items. */
export const sameShallow = (a: unknown, b: unknown): boolean => {
  if (sameItem(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => sameItem((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** `read`, but the value before comes back while the new one is the same: a stable snapshot. */
export const stableRead = <T,>(read: () => T, same: (a: T, b: T) => boolean = sameShallow): (() => T) => {
  let last: { v: T } | null = null;
  return () => {
    const v = read();
    if (last && same(last.v, v)) return last.v;
    last = { v };
    return v;
  };
};

/**
 * A value computed from stores, followed while the component is shown. `subscribe` should be made
 * once (module scope); `read` may be a new function each render.
 */
export function useLive<T>(subscribe: Subscribe, read: () => T, same: (a: T, b: T) => boolean = sameShallow): T {
  const cache = useRef<{ v: T } | null>(null);
  const get = useCallback(() => {
    const v = read();
    if (cache.current && same(cache.current.v, v)) return cache.current.v;
    cache.current = { v };
    return v;
  }, [read, same]);
  return useSyncExternalStore(subscribe, get, get);
}
