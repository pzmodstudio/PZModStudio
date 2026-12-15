import './helpSpotlight.css';
import './goTo.css';

export const FLASH_MS = 2500;
const PAD = 4;
let stopLast: (() => void) | null = null;

export const motionIsReduced = () =>
  document.documentElement.getAttribute('data-motion') === 'reduced' ||
  document.documentElement.getAttribute('data-effects') === 'reduced' ||
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const flashTarget = (el: HTMLElement, ms = FLASH_MS): (() => void) => {
  stopLast?.();
  const ring = document.createElement('div');
  ring.className = 'pz-goto-ring';
  ring.setAttribute('aria-hidden', 'true');
  if (motionIsReduced()) ring.setAttribute('data-still', 'true');
  ring.style.setProperty('--pz-goto-ms', `${ms}ms`);
  document.body.appendChild(ring);
  let raf = 0;
  const place = () => {
    const r = el.getBoundingClientRect();
    const gone = !el.isConnected || r.width === 0 || r.height === 0;
    ring.style.visibility = gone ? 'hidden' : 'visible';
    if (!gone) {
      ring.style.left = `${r.left - PAD}px`;
      ring.style.top = `${r.top - PAD}px`;
      ring.style.width = `${r.width + PAD * 2}px`;
      ring.style.height = `${r.height + PAD * 2}px`;
    }
    raf = requestAnimationFrame(place);
  };
  place();
  el.setAttribute('data-goto-lit', 'true');
  const timer = window.setTimeout(() => stop(), ms);
  const stop = () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    ring.remove();
    el.removeAttribute('data-goto-lit');
    if (stopLast === stop) stopLast = null;
  };
  stopLast = stop;
  return stop;
};
