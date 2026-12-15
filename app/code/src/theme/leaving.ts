/**
 * How a toast or a dialog leaves. With a kit look on, it stays a moment marked data-leaving="true"
 * so the kit's CSS can play its way out (a note unpinned, a clipboard put down); without a kit, or
 * with reduced motion, it goes at once, as it always did. Menus have their own fade (ContextMenu's
 * FADE_MS) and carry the same attribute while it runs.
 */
export const LEAVE_MS = 180;

/** The wait before a leaving toast or dialog is taken away: LEAVE_MS under a kit, else 0. */
export const leaveDelay = (): number => {
  if (typeof document === 'undefined') return 0;
  const root = document.documentElement;
  return root.hasAttribute('data-kit-ready') && root.getAttribute('data-motion') !== 'reduced' ? LEAVE_MS : 0;
};
