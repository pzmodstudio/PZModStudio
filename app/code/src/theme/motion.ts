/**
 * One switch for "less movement": `data-motion="reduced"` on <html> when the app's "Fewer
 * effects" is on (data-effects="reduced") or Windows asks for less motion
 * (prefers-reduced-motion). CSS that stops an animation keys on it, so both stop the same ones.
 */
export const motionReduced = (effects: string | null, osReduce: boolean): boolean => effects === 'reduced' || osReduce;

export const watchMotion = (): void => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const apply = () => root.setAttribute('data-motion', motionReduced(root.getAttribute('data-effects'), !!media?.matches) ? 'reduced' : 'full');
  apply();
  media?.addEventListener?.('change', apply);
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-effects'] });
};
