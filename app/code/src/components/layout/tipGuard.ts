import { useEffect } from 'react';

const CHECK_MS = 400;
const CLOSERS: (keyof WindowEventMap)[] = ['blur', 'resize', 'pointerdown', 'wheel', 'scroll'];

const is = (el: Element, sel: string) => {
  try {
    return el.matches(sel);
  } catch {
    return false;
  }
};

export const focusShowsTip = (el: HTMLElement): boolean => is(el, ':focus-visible');

export const tipStillWanted = (el: HTMLElement | null): boolean =>
  !!el && el.isConnected && (is(el, ':hover') || (el === document.activeElement && focusShowsTip(el)));

export function useTipGuard(shown: boolean, anchor: { current: HTMLElement | null }, hide: () => void) {
  useEffect(() => {
    if (!shown) return;
    const check = window.setInterval(() => !tipStillWanted(anchor.current) && hide(), CHECK_MS);
    CLOSERS.forEach((n) => window.addEventListener(n, hide, true));
    return () => {
      window.clearInterval(check);
      CLOSERS.forEach((n) => window.removeEventListener(n, hide, true));
    };
  }, [shown, anchor, hide]);
}
